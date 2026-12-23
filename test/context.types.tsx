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

<Counter />;
<Counter context={{ theme: 'dark' }} />;
// @ts-expect-error Theme must match the app schema.
<Counter context={{ theme: 'blue' }} />;
// @ts-expect-error An override cannot erase a required field.
<Counter context={{ theme: undefined }} />;
// @ts-expect-error Runtime methods cannot be overridden.
<Counter context={{ setState: () => {} }} />;
// @ts-expect-error A number theme is incompatible with the inherited schema.
<WrongTheme />;
// @ts-expect-error An override cannot introduce a second context schema.
<WrongTheme context={{ theme: 1 }} />;
// @ts-expect-error Optional context parameters still check the inherited schema.
<MissingField />;
// @ts-expect-error Required state needs a default.
<MissingInitializer />;
// @ts-expect-error The root requires the full schema.
mount(document.body, <Counter />, { theme: 'light' });
