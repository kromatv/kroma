import type { WidgetNode } from '../template/schema';
import { nodesOf, type WidgetChildren } from './children';

type Part<P> = (props: P) => WidgetNode | WidgetNode[];

/** The automatic JSX runtime a widget file opts into with
 * `@jsxImportSource @kromatv/widgets`: a part is a plain function, called at
 * once, and the result is the node tree itself. Nothing renders, nothing
 * re-renders. */
export function jsx<P>(part: Part<P>, props: P): WidgetNode | WidgetNode[] {
  return part(props);
}

export const jsxs = jsx;
export const jsxDEV = jsx;

export function Fragment(props: { children?: WidgetChildren }): WidgetNode[] {
  return nodesOf(props.children);
}

export declare namespace JSX {
  type Element = WidgetNode | WidgetNode[];
  type IntrinsicElements = Record<string, never>;
  interface ElementChildrenAttribute {
    children: unknown;
  }
}
