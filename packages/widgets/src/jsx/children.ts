import type { WidgetNode } from '../template/schema';

/** What a widget part may hold: nodes, lists of them from a fragment or a
 * `map`, and the blanks a condition leaves. */
export type WidgetChildren = WidgetNode | readonly (WidgetChildren | undefined)[] | false | null;

export function nodesOf(children: WidgetChildren | undefined): WidgetNode[] {
  if (!children) {
    return [];
  }
  return 'type' in children ? [children] : children.flatMap((child) => nodesOf(child));
}

/** The one node a part that takes a single child wraps, or a column of several. */
export function oneNode(children: WidgetChildren | undefined): WidgetNode {
  const nodes = nodesOf(children);
  const [only] = nodes;
  return nodes.length === 1 && only ? only : { type: 'stack', axis: 'column', children: nodes };
}
