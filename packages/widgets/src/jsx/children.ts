import type { WidgetNode } from '../template/schema';

/** What a widget part may hold: nodes, lists of them from a fragment or a
 * `map`, and the blanks a condition leaves. */
export type WidgetChildren = WidgetNode | readonly (WidgetChildren | undefined)[] | false | null;

export function nodesOf(children: WidgetChildren | undefined): WidgetNode[] {
  if (children === false || children === null || children === undefined) {
    return [];
  }
  if (Array.isArray(children)) {
    return children.flatMap((child: WidgetChildren | undefined) => nodesOf(child));
  }
  return isNode(children) ? [children] : [];
}

function isNode(value: WidgetChildren | undefined): value is WidgetNode {
  return typeof value === 'object' && value !== null && 'type' in value;
}

/** The one node a part that takes a single child wraps, or a column of several. */
export function oneNode(children: WidgetChildren | undefined): WidgetNode {
  const nodes = nodesOf(children);
  const [only] = nodes;
  return nodes.length === 1 && only ? only : { type: 'stack', axis: 'column', children: nodes };
}
