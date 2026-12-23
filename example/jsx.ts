import { createRenderer, jsx } from '../src';
import type { IntrinsicElements as HTML, ManagedProps, VNode } from '../src';

export type AppContext = {
  theme: 'light' | 'dark';
  track: (event: string) => void;
};

export const mount = createRenderer<AppContext>();

export function h(...args: Parameters<typeof jsx>): VNode {
  return jsx(...args);
}

export namespace h {
  export namespace JSX {
    export type Element = VNode;
    export type ElementType = keyof HTML | ((...args: never[]) => import('../src').Child);
    export type IntrinsicElements = HTML;
    export type LibraryManagedAttributes<Fn, Props> =
      Fn extends (...args: never[]) => import('../src').Child ? ManagedProps<AppContext, Fn, Props> : Props;
    export interface ElementChildrenAttribute {
      children: unknown;
    }
  }
}
