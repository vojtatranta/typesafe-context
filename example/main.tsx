import type { ComponentContext } from '../src';
import { h, mount, type AppContext } from './jsx';

type CounterState = { count: number };

function Counter(
  props: { label: string },
  state: CounterState,
  context: ComponentContext<AppContext, CounterState>,
) {
  context.onMount(() => context.track(`mounted: ${props.label}`));

  return (
    <button
      data-theme={context.theme}
      onClick={() => context.setState(previous => ({ count: previous.count + 1 }))}
    >
      {props.label}: {state.count}
    </button>
  );
}

Counter.initialState = (): CounterState => ({ count: 0 });

type DashboardState = { dark: boolean };

function Dashboard(
  _props: {},
  state: DashboardState,
  context: ComponentContext<AppContext, DashboardState>,
) {
  return (
    <main>
      <h1>Typesafe context</h1>
      <button onClick={() => context.setState(previous => ({ dark: !previous.dark }))}>
        Toggle subtree theme
      </button>
      <Counter label="Inherited theme" />
      <Counter label="Subtree theme" context={{ theme: state.dark ? 'dark' : 'light' }} />
    </main>
  );
}

Dashboard.initialState = (): DashboardState => ({ dark: true });

mount(document.querySelector<HTMLElement>('#app')!, <Dashboard />, {
  theme: 'light',
  track: event => console.log(event),
});
