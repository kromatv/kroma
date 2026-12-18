import type { TemplateBundle, WidgetNode } from '../template/schema';

function ownColors(node: WidgetNode): (string | undefined)[] {
  switch (node.type) {
    case 'stack':
      return [node.fill];
    case 'text':
      return [node.color];
    case 'progress':
      return [node.color, node.track];
    default:
      return [];
  }
}

function childrenOf(node: WidgetNode): WidgetNode[] {
  switch (node.type) {
    case 'stack':
      return node.children;
    case 'link':
    case 'each':
      return [node.child];
    case 'when':
      return node.otherwise ? [node.child, node.otherwise] : [node.child];
    default:
      return [];
  }
}

function colorsOf(node: WidgetNode): string[] {
  const own = ownColors(node).filter((name): name is string => name !== undefined);
  return own.concat(childrenOf(node).flatMap(colorsOf));
}

/** The colour names a bundle's templates use and its tokens do not define. */
export function unknownColors(bundle: TemplateBundle): string[] {
  const used = bundle.widgets.flatMap((widget) =>
    Object.values(widget.families).flatMap((family) =>
      colorsOf(family.content).concat(family.background ?? []),
    ),
  );
  return [...new Set(used)].filter((name) => !(name in bundle.tokens.colors));
}
