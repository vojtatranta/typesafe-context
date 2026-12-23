// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import type { ComponentContext } from '../src';
import { h, mount, type AppContext } from '../example/jsx';

test('preserves keyed DOM and state, delegates clicks, and updates inherited context', async () => {
  const track = vi.fn();
  const cleaned = vi.fn();
  const parentClick = vi.fn();
  const container = document.createElement('div');
  const rootListener = vi.spyOn(container, 'addEventListener');

  function Counter(props: { label: string }, count: number, context: ComponentContext<AppContext, number>) {
    context.onMount(() => {
      context.track(props.label);
      return () => cleaned(props.label);
    });
    return <button onClick={event => {
      expect(event.currentTarget).toBeInstanceOf(HTMLButtonElement);
      event.stopPropagation();
      context.setState(previous => previous + 1);
    }}>{props.label} {context.theme} {count}</button>;
  }
  Counter.initialState = () => 0;

  function Wrapper(props: { children: ReturnType<typeof h>[] }) {
    return <section onClick={parentClick}>{props.children}</section>;
  }

  const root = mount(container, <Wrapper>
    <Counter key="a" label="A" />
    <Counter key="b" label="B" context={{ theme: 'dark' }} />
  </Wrapper>, { theme: 'light', track });
  const [a, b] = container.querySelectorAll('button');

  expect(rootListener.mock.calls.filter(([name]) => name === 'click')).toHaveLength(1);
  expect(track.mock.calls).toEqual([['A'], ['B']]);
  expect(a.textContent).toBe('A light 0');
  expect(b.textContent).toBe('B dark 0');
  a.click();
  await Promise.resolve();
  expect(parentClick).not.toHaveBeenCalled();
  expect(a.textContent).toBe('A light 1');
  expect(b.textContent).toBe('B dark 0');

  root.update(<Wrapper>
    <Counter key="b" label="B" context={{ theme: 'light' }} />
    <Counter key="a" label="Renamed" />
  </Wrapper>, { theme: 'dark', track });
  expect([...container.querySelectorAll('button')]).toEqual([b, a]);
  expect(a.textContent).toBe('Renamed dark 1');
  expect(b.textContent).toBe('B light 0');

  root.update(<Wrapper children={[<Counter key="a" label="Renamed" />]} />);
  expect(cleaned.mock.calls).toEqual([['B']]);
  expect(track).toHaveBeenCalledTimes(2);
  root.unmount();
  expect(container.childNodes).toHaveLength(0);
  expect(cleaned.mock.calls).toEqual([['B'], ['A']]);
});

test('patches a component whose root element changes', () => {
  function Switch(props: { enabled: boolean }) {
    return props.enabled ? <strong>On</strong> : null;
  }

  const container = document.createElement('div');
  const root = mount(container, <div><Switch enabled={false} /><span>Next</span></div>, {
    theme: 'light',
    track: () => {},
  });
  const sibling = container.querySelector('span');

  root.update(<div><Switch enabled /><span>Next</span></div>);
  expect(container.textContent).toBe('OnNext');
  expect(container.querySelector('span')).toBe(sibling);
  root.update(<div><Switch enabled={false} /><span>Next</span></div>);
  expect(container.textContent).toBe('Next');
});

test('inherits context through intermediate components and scopes overrides to their descendants', () => {
  const track = vi.fn();
  const scopedTrack = vi.fn();
  const container = document.createElement('div');

  function Leaf(props: { label: string }, _state: undefined, context: ComponentContext<AppContext>) {
    return <button onClick={() => context.track(props.label)}>{props.label} {context.theme}</button>;
  }

  function Section(props: { label: string }) {
    return <section><Leaf label={props.label} /></section>;
  }

  const root = mount(container, (
    <main>
      <Section label="Inherited" />
      <Section label="Theme only" context={{ theme: 'dark' }} />
      <Section label="Scoped tracker" context={{ theme: 'dark', track: scopedTrack }} />
    </main>
  ), { theme: 'light', track });

  const buttons = [...container.querySelectorAll('button')];
  expect(buttons.map(button => button.textContent)).toEqual([
    'Inherited light',
    'Theme only dark',
    'Scoped tracker dark',
  ]);
  buttons.forEach(button => button.click());
  expect(track.mock.calls).toEqual([['Inherited'], ['Theme only']]);
  expect(scopedTrack.mock.calls).toEqual([['Scoped tracker']]);
  root.unmount();
});

test('reuses shallow-equal component output and still renders a child with updated state', async () => {
  type State = { count: number };
  const renders = vi.fn();
  const container = document.createElement('div');
  const track = vi.fn();

  function Counter(props: { label: string }, state: State, context: ComponentContext<AppContext, State>) {
    renders('counter', props.label, state.count, context.theme);
    return <div>
      <button onClick={() => context.setState(previous => ({ ...previous }))}>Same state</button>
      <button onClick={() => context.setState(previous => ({ count: previous.count + 1 }))}>
        {props.label} {state.count} {context.theme}
      </button>
    </div>;
  }
  Counter.initialState = (): State => ({ count: 0 });

  function Parent(props: { label: string }) {
    renders('parent', props.label);
    return <section><Counter label={props.label} /></section>;
  }

  const root = mount(container, <Parent label="A" />, { theme: 'light', track });
  const [sameState, increment] = container.querySelectorAll('button');

  renders.mockClear();
  root.update(<Parent label="A" />, { theme: 'light', track });
  sameState.click();
  await Promise.resolve();
  expect(renders).not.toHaveBeenCalled();

  increment.click();
  await Promise.resolve();
  expect(renders.mock.calls).toEqual([['counter', 'A', 1, 'light']]);
  expect(increment.textContent).toBe('A 1 light');

  renders.mockClear();
  root.update(<Parent label="B" />);
  expect(renders.mock.calls).toEqual([['parent', 'B'], ['counter', 'B', 1, 'light']]);

  renders.mockClear();
  root.update(<Parent label="B" />, { theme: 'dark', track });
  expect(renders.mock.calls).toEqual([['parent', 'B'], ['counter', 'B', 1, 'dark']]);
  root.unmount();
});

test('compares effective context after merging overrides', () => {
  const renders = vi.fn();
  const track = vi.fn();
  const replacementTrack = vi.fn();
  const container = document.createElement('div');

  function Leaf(_props: {}, _state: undefined, context: ComponentContext<AppContext>) {
    renders(context.theme, context.track);
    return <span>{context.theme}</span>;
  }

  function Parent() {
    return <section><Leaf context={{ theme: 'dark' }} /></section>;
  }

  const root = mount(container, <Parent />, { theme: 'light', track });
  expect(renders.mock.calls).toEqual([['dark', track]]);

  root.update(<Parent />, { theme: 'dark', track });
  expect(renders).toHaveBeenCalledTimes(1);

  root.update(<Parent />, { theme: 'dark', track: replacementTrack });
  expect(renders.mock.calls).toEqual([['dark', track], ['dark', replacementTrack]]);
  root.unmount();
});
