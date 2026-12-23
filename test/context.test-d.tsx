import { expectTypeOf, test } from 'vitest';
import type { ComponentContext } from '../src';
import { h, mount, type AppContext } from '../example/jsx';

function Counter(_props: {}, state: number, context: ComponentContext<AppContext, number>) {
  return <button data-theme={context.theme}>{state}</button>;
}
Counter.initialState = () => 0;

function WrongTheme(_props: {}, _state: undefined, context: ComponentContext<{ theme: number }>) {
  return <span>{context.theme}</span>;
}

function MissingField(_props: {}, _state: undefined, context?: ComponentContext<AppContext & { account: string }>) {
  return <span>{context?.account}</span>;
}

function MissingInitializer(_props: {}, state: number) {
  return <span>{state}</span>;
}

function Section() {
  return <section><Counter /></section>;
}

test('accepts inherited context and typed partial overrides', () => {
  expectTypeOf<Parameters<typeof Counter>[2]['theme']>().toEqualTypeOf<'light' | 'dark'>();
  expectTypeOf(<Section />).toEqualTypeOf<h.JSX.Element>();
  expectTypeOf(<Section context={{ theme: 'dark' }} />).toEqualTypeOf<h.JSX.Element>();
  expectTypeOf(<Counter context={{ track: event => { expectTypeOf(event).toEqualTypeOf<string>(); } }} />)
    .toEqualTypeOf<h.JSX.Element>();
});

test('rejects invalid overrides at the child or an intermediate boundary', () => {
  // @ts-expect-error Theme must match the app schema.
  <Counter context={{ theme: 'blue' }} />;
  // @ts-expect-error The same schema applies to components without a context parameter.
  <Section context={{ theme: 1 }} />;
  // @ts-expect-error An override cannot erase a required field.
  <Counter context={{ theme: undefined }} />;
  // @ts-expect-error Runtime methods cannot be overridden.
  <Counter context={{ setState: () => {} }} />;
  // @ts-expect-error The replacement tracker must accept a string.
  <Section context={{ track: (event: number) => event.toFixed() }} />;
});

test('rejects components whose context the app cannot supply', () => {
  // @ts-expect-error A number theme is incompatible with the inherited schema.
  <WrongTheme />;
  // @ts-expect-error An override cannot introduce a second context schema.
  <WrongTheme context={{ theme: 1 }} />;
  // @ts-expect-error Optional context parameters still check the inherited schema.
  <MissingField />;
  // @ts-expect-error The root requires the full schema.
  mount(document.body, <Counter />, { theme: 'light' });
});

test('requires a default for required state', () => {
  // @ts-expect-error Required state needs a default.
  <MissingInitializer />;
});
