# Typesafe Context

An experimental TypeScript JSX runtime with plain-function components, inherited context, and DOM reconciliation.

```sh
npm ci
npm run dev
npm test
npm run build
```

## Component API

```tsx
import type { ComponentContext } from './src';
import { h, mount, type AppContext } from './example/jsx';

type State = { count: number };

function Counter(
  props: { label: string },
  state: State,
  context: ComponentContext<AppContext, State>,
) {
  context.onMount(() => context.track(props.label));

  return (
    <button
      data-theme={context.theme}
      onClick={() => context.setState(previous => ({ count: previous.count + 1 }))}
    >
      {props.label}: {state.count}
    </button>
  );
}

Counter.initialState = (): State => ({ count: 0 });

function CounterSection(props: { label: string }) {
  return (
    <section>
      <Counter label={props.label} />
    </section>
  );
}

function App() {
  return (
    <main>
      <CounterSection label="Root theme" />
      <CounterSection label="Dark theme" context={{ theme: 'dark' }} />
    </main>
  );
}

mount(document.querySelector<HTMLElement>('#app')!, <App />, {
  theme: 'light',
  track: event => console.log(event),
});
```

The first counter receives `theme: 'light'` from the root. The second receives `theme: 'dark'` from its parent’s override. Both inherit the root’s `track` function. `CounterSection` only passes `label` to `Counter`. The renderer carries context through the section and supplies it as the counter’s third argument.

### Type-safe context

The [JSX binding](example/jsx.ts) uses `AppContext` to check the root values, JSX overrides, and each component’s context requirements. These examples extend the snippet above.

```tsx
// @ts-expect-error AppContext only allows 'light' or 'dark'.
<CounterSection label="Invalid theme" context={{ theme: 'blue' }} />;

function NumericTheme(
  _props: {},
  _state: undefined,
  context: ComponentContext<{ theme: number }>,
) {
  return <span>{context.theme}</span>;
}

// @ts-expect-error The inherited AppContext cannot supply a numeric theme.
<NumericTheme />;

// @ts-expect-error The root must provide track as well as theme.
mount(document.querySelector<HTMLElement>('#app')!, <App />, { theme: 'light' });
```

Keep `strict` and `exactOptionalPropertyTypes` enabled to reject explicit `undefined` overrides of required fields. See the [compile-time tests](test/context.test-d.tsx) for more cases. Run `npm test` to run the Vitest runtime and type suites together.

The renderer calls `initialState` once per mounted instance. `context.setState` accepts a replacement or updater function and batches renders in a microtask. `context.onMount` runs after DOM insertion, and its optional return value runs on unmount. Use `root.update(view, context?)` to replace the root view or context.

The renderer walks the tree on each update and patches existing DOM nodes. Each component instance reuses its last render when props, state, and effective context are shallowly equal. Plain objects and arrays compare their own values with `Object.is`. Nested objects, callbacks, and JSX children compare by reference. Update state and props immutably so changes are visible to the comparison. Descendants can still render when a parent reuses its output. Stable sibling keys preserve component state and DOM identity through reordering. Bubbling events are delegated through one root listener per event type. Components return a single root node, text, or an empty value. Use `onFocusIn` and `onFocusOut` for delegated focus events.
