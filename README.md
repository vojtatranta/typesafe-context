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
import { h, type AppContext } from './example/jsx';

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

const inherited = <Counter label="Inherited theme" />;
const overridden = <Counter label="Dark theme" context={{ theme: 'dark' }} />;
```

The JSX binding in [example/jsx.ts](example/jsx.ts) connects the renderer to the application's context schema. Mount supplies the complete schema once. Each component receives the nearest context automatically, including across components that omit the context parameter. An explicit `context` override shallowly merges into the inherited context for that component and its descendants. TypeScript rejects incompatible component context requirements and invalid JSX overrides. Keep `strict` and `exactOptionalPropertyTypes` enabled to reject explicit `undefined` overrides of required fields.

The renderer calls `initialState` once per mounted instance. `context.setState` accepts a replacement or updater function and batches renders in a microtask. `context.onMount` runs after DOM insertion, and its optional return value runs on unmount. Use `root.update(view, context?)` to replace the root view or context.

The renderer walks the tree on each update and patches existing DOM nodes. Stable sibling keys preserve component state and DOM identity through reordering. Bubbling events are delegated through one root listener per event type. Components return a single root node, text, or an empty value. Use `onFocusIn` and `onFocusOut` for delegated focus events.
