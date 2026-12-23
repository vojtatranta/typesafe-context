declare const contextSchema: unique symbol;

type Cleanup = () => void;
export type ComponentContext<Context extends object, State = undefined> =
  Readonly<Context> & {
    readonly [contextSchema]?: Context;
    setState(update: State | ((previous: State) => State)): void;
    onMount(effect: () => void | Cleanup): void;
  };

type Props = Record<string, unknown>;
type Key = string | number;
type Component = (...args: never[]) => Child;
type Tag = string | Component;
export type Child = VNode | string | number | boolean | null | undefined;
export type Children = Child | readonly Children[];

export interface VNode {
  type: Tag;
  props: Props;
  children: Children[];
  key?: Key | undefined;
}

export type ManagedProps<App extends object, Fn extends Component, P> =
  '2' extends keyof Parameters<Fn>
    ? App extends RequiredContext<NonNullable<Parameters<Fn>[2]>>
      ? WithInitializer<App, Fn, P>
      : never
    : WithInitializer<App, Fn, P>;

type RequiredContext<Context> = typeof contextSchema extends keyof Context
  ? NonNullable<Context[typeof contextSchema]>
  : never;

type WithInitializer<App extends object, Fn extends Component, P> =
  undefined extends Parameters<Fn>[1]
    ? Attributes<App, P>
    : Fn extends { initialState: () => Parameters<Fn>[1] }
      ? Attributes<App, P>
      : never;

type Attributes<App extends object, P> = Omit<P, 'key' | 'context'> & {
  key?: Key;
  context?: Partial<App>;
};

type EventAttributes = {
  onClick?: (event: MouseEvent) => void;
  onInput?: (event: Event) => void;
  onChange?: (event: Event) => void;
  onSubmit?: (event: SubmitEvent) => void;
  onKeyDown?: (event: KeyboardEvent) => void;
  onKeyUp?: (event: KeyboardEvent) => void;
  onFocusIn?: (event: FocusEvent) => void;
  onFocusOut?: (event: FocusEvent) => void;
};

export type IntrinsicElements = {
  [Tag in keyof HTMLElementTagNameMap]: EventAttributes & {
    key?: Key;
    children?: Children;
    id?: string;
    className?: string;
    title?: string;
    role?: string;
    type?: string;
    value?: string | number;
    checked?: boolean;
    disabled?: boolean;
    href?: string;
    htmlFor?: string;
    name?: string;
    placeholder?: string;
    [data: `data-${string}`]: string | number | boolean | undefined;
    [aria: `aria-${string}`]: string | number | boolean | undefined;
  };
};

export function jsx(type: Tag, props: Props | null, ...children: Children[]): VNode {
  // JSX development transforms may inject call-site metadata.
  const { key, __self, __source, ...attributes } = props ?? {};
  return {
    type,
    props: attributes,
    children: children.length ? children : [attributes.children as Children],
    key: key as Key | undefined,
  };
}

type NodeType = Tag | '#text' | '#empty';
interface Instance {
  type: NodeType;
  key?: Key | undefined;
  dom: Node;
  children: Instance[];
  props: Props;
  state?: unknown;
  renderCache?: { props: Props; state: unknown; context: object; output: Child };
  active: boolean;
  cleanup: Cleanup[];
}
type Listener = (event: Event) => void;

function shallowEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') {
    return false;
  }

  const prototype = Reflect.getPrototypeOf(left);
  if (prototype !== Reflect.getPrototypeOf(right)) return false;
  if (prototype !== null && prototype !== Object.prototype && !Array.isArray(left)) return false;

  const leftKeys = Reflect.ownKeys(left);
  return leftKeys.length === Reflect.ownKeys(right).length && leftKeys.every(key =>
    Object.hasOwn(right, key) && Object.is(Reflect.get(left, key), Reflect.get(right, key)),
  );
}

function flatten(children: Children): Child[] {
  return Array.isArray(children)
    ? children.flatMap(flatten)
    : typeof children === 'boolean' || children == null
      ? []
      : [children as Child];
}

function dispose(instance: Instance): void {
  instance.active = false;
  instance.children.forEach(dispose);
  instance.cleanup.forEach(cleanup => cleanup());
}

export function createRenderer<App extends object>() {
  return function mount(container: HTMLElement, initialView: Child, context: App) {
    const document = container.ownerDocument;
    const handlers = new WeakMap<Node, Map<string, Listener>>();
    const delegated = new Map<string, Listener>();
    let view = initialView;
    let root: Instance | undefined;
    let active = true;
    let scheduled = false;
    let effects: (() => void)[] = [];

    function schedule(): void {
      if (scheduled || !active) return;
      scheduled = true;
      queueMicrotask(() => {
        if (scheduled && active) render();
      });
    }

    function delegate(name: string): void {
      if (delegated.has(name)) return;
      const listener: Listener = event => {
        for (const target of event.composedPath()) {
          if (target === container) break;
          const handler = handlers.get(target as Node)?.get(name);
          if (!handler) continue;
          const scoped = new Proxy(event, {
            get(original, property) {
              if (property === 'currentTarget') return target;
              const value: unknown = Reflect.get(original, property, original);
              return typeof value === 'function' ? value.bind(original) : value;
            },
          });
          handler(scoped);
          if (event.cancelBubble) break;
        }
      };
      delegated.set(name, listener);
      container.addEventListener(name, listener);
    }

    function updateProps(element: HTMLElement, previous: Props, next: Props): void {
      for (const name of new Set([...Object.keys(previous), ...Object.keys(next)])) {
        const value = next[name];
        if (name === 'children') continue;
        if ((name !== 'value' && name !== 'checked') && Object.is(value, previous[name])) continue;
        if (/^on[A-Z]/.test(name)) {
          const event = name.slice(2).toLowerCase();
          let listeners = handlers.get(element);
          if (typeof value === 'function') {
            if (!listeners) handlers.set(element, listeners = new Map());
            listeners.set(event, value as Listener);
            delegate(event);
          } else {
            listeners?.delete(event);
          }
          continue;
        }
        if (name === 'value' && 'value' in element) {
          const text = value == null ? '' : String(value);
          if (element.value !== text) element.value = text;
          continue;
        }
        if (name === 'checked' && 'checked' in element) {
          element.checked = Boolean(value);
          continue;
        }
        const attribute = name === 'className' ? 'class' : name === 'htmlFor' ? 'for' : name;
        const stringBoolean = attribute.startsWith('aria-') || attribute.startsWith('data-');
        if (value == null || (value === false && !stringBoolean)) element.removeAttribute(attribute);
        else element.setAttribute(attribute, value === true && !stringBoolean ? '' : String(value));
      }
    }

    function reconcileChildren(element: Node, old: Instance[], children: Child[], inherited: object): Instance[] {
      const keyed = new Map(old.filter(child => child.key !== undefined).map(child => [child.key, child]));
      const unkeyed = old.filter(child => child.key === undefined);
      const used = new Set<Instance>();
      const keys = new Set<Key>();
      for (const child of children) {
        const key = vnodeOf(child)?.key;
        if (key === undefined) continue;
        if (keys.has(key)) throw new Error(`Duplicate JSX key ${key}`);
        keys.add(key);
      }
      let index = 0;
      const next = children.map(child => {
        const key = vnodeOf(child)?.key;
        const previous = key === undefined ? unkeyed[index++] : keyed.get(key);
        if (previous) used.add(previous);
        return patch(element, previous, child, inherited);
      });
      for (const child of old) {
        if (used.has(child)) continue;
        dispose(child);
        element.removeChild(child.dom);
      }
      let cursor = element.firstChild;
      for (const child of next) {
        if (child.dom === cursor) cursor = cursor.nextSibling;
        else element.insertBefore(child.dom, cursor);
      }
      return next;
    }

    function vnodeOf(child: Child): VNode | undefined {
      return child && typeof child === 'object' ? child : undefined;
    }

    function patch(parent: Node, previous: Instance | undefined, child: Child, inherited: object): Instance {
      const vnode = vnodeOf(child);
      const type = vnode?.type ?? (typeof child === 'string' || typeof child === 'number' ? '#text' : '#empty');
      const fresh = previous?.type !== type || previous.key !== vnode?.key;
      const instance: Instance = fresh
        ? { type, key: vnode?.key, dom: document.createComment(''), children: [], props: {}, active: true, cleanup: [] }
        : previous;
      const oldDom = previous?.dom;

      if (typeof type === 'function' && vnode) {
        const { context: override, children: _, ...props } = vnode.props;
        const effective = { ...inherited, ...override as object | undefined };
        props.children = vnode.children.length === 1 ? vnode.children[0] : vnode.children;
        const component = type as unknown as ((props: Props, state: unknown, context: object) => Child)
          & { initialState?: () => unknown };
        if (fresh) instance.state = component.initialState?.();
        const state = instance.state;
        let cached = instance.renderCache;
        if (!cached || !shallowEqual(cached.props, props) || !shallowEqual(cached.state, state)
          || !shallowEqual(cached.context, effective)) {
          const output = component(props, state, {
            ...effective,
            setState(update: unknown) {
              if (!instance.active) return;
              const next: unknown = typeof update === 'function' ? update(instance.state) : update;
              if (Object.is(next, instance.state)) return;
              instance.state = next;
              schedule();
            },
            onMount(effect: () => void | Cleanup) {
              if (fresh) effects.push(() => {
                if (!instance.active) return;
                const cleanup = effect();
                if (cleanup) instance.cleanup.push(cleanup);
              });
            },
          });
          cached = { props, state, context: effective, output };
          instance.renderCache = cached;
        }
        // A descendant can have a pending update even when this component reuses its output.
        instance.children = [patch(parent, instance.children[0], cached.output, effective)];
        instance.dom = instance.children[0].dom;
      } else if (type === '#text') {
        const value = String(child);
        if (fresh) instance.dom = document.createTextNode(value);
        else if (instance.dom.nodeValue !== value) instance.dom.nodeValue = value;
      } else if (type !== '#empty' && vnode && typeof type === 'string') {
        const element = fresh ? document.createElement(type) : instance.dom as HTMLElement;
        updateProps(element, instance.props, vnode.props);
        instance.props = vnode.props;
        instance.children = reconcileChildren(element, instance.children, flatten(vnode.children), inherited);
        instance.dom = element;
      }

      if (fresh && previous) {
        dispose(previous);
        parent.replaceChild(instance.dom, oldDom!);
      }
      return instance;
    }

    function render(): void {
      scheduled = false;
      effects = [];
      root = patch(container, root, view, context);
      if (root.dom.parentNode !== container) container.appendChild(root.dom);
      const mounted = effects;
      effects = [];
      mounted.forEach(effect => effect());
    }

    container.replaceChildren();
    render();
    return {
      update(next: Child, nextContext = context) {
        if (!active) return;
        view = next;
        context = nextContext;
        render();
      },
      unmount() {
        if (!active) return;
        active = false;
        if (root) {
          dispose(root);
          root.dom.parentNode?.removeChild(root.dom);
        }
        for (const [name, listener] of delegated) container.removeEventListener(name, listener);
        delegated.clear();
      },
    };
  };
}
