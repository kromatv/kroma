import type {
  EachNode,
  FamilyTemplate,
  ImageNode,
  LinkNode,
  ProgressNode,
  StackNode,
  TextNode,
  WhenNode,
  WidgetNode,
} from '../template/schema';
import { fraction, list, read, type Scope, text, truthy } from './path';

export type ResolvedStack = Omit<StackNode, 'children'> & { children: ResolvedNode[] };
export type ResolvedText = Omit<TextNode, 'value'> & { value: string };
export type ResolvedImage = Omit<ImageNode, 'source'> & { source: string };
export type ResolvedProgress = Omit<ProgressNode, 'value'> & { value: number };
export type ResolvedLink = Omit<LinkNode, 'href' | 'child'> & { href: string; child: ResolvedNode };

/** A node with every binding read, every `each` repeated and every `when`
 * decided: what an interpreter draws. */
export type ResolvedNode =
  | ResolvedStack
  | ResolvedText
  | ResolvedImage
  | ResolvedProgress
  | ResolvedLink
  | { type: 'spacer'; size?: NonNullable<StackNode['gap']> }
  | { type: 'mark'; size: number };

export type ResolvedFamily = { href?: string; background?: string; content: ResolvedNode };

function resolveEach(node: EachNode, scope: Scope): ResolvedNode[] {
  const items = list(node.of, scope).slice(0, node.limit);
  return items.flatMap((item) => resolveNode(node.child, { root: scope.root, item }));
}

function resolveWhen(node: WhenNode, scope: Scope): ResolvedNode[] {
  const branch = truthy(read(node.test, scope)) ? node.child : node.otherwise;
  return branch ? resolveNode(branch, scope) : [];
}

function resolveStack(node: StackNode, scope: Scope): ResolvedStack {
  return { ...node, children: node.children.flatMap((child) => resolveNode(child, scope)) };
}

function resolveImage(node: ImageNode, scope: Scope): ResolvedImage[] {
  const source = text(node.source, scope);
  return source ? [{ ...node, source }] : [];
}

function resolveLink(node: LinkNode, scope: Scope): ResolvedNode[] {
  const child = asOne(resolveNode(node.child, scope));
  const href = text(node.href, scope);
  return href ? [{ type: 'link', href, child }] : [child];
}

/** Resolves one node to the zero or more nodes it stands for. */
export function resolveNode(node: WidgetNode, scope: Scope): ResolvedNode[] {
  switch (node.type) {
    case 'stack':
      return [resolveStack(node, scope)];
    case 'text':
      return [{ ...node, value: text(node.value, scope) }];
    case 'image':
      return resolveImage(node, scope);
    case 'progress':
      return [{ ...node, value: fraction(node.value, scope) }];
    case 'link':
      return resolveLink(node, scope);
    case 'each':
      return resolveEach(node, scope);
    case 'when':
      return resolveWhen(node, scope);
    default:
      return [node];
  }
}

function asOne(nodes: ResolvedNode[]): ResolvedNode {
  const [only] = nodes;
  return nodes.length === 1 && only ? only : { type: 'stack', axis: 'column', children: nodes };
}

/** Fills one family's layout with a widget's data. */
export function resolveFamily(template: FamilyTemplate, data: unknown): ResolvedFamily {
  const scope: Scope = { root: data };
  const href = template.href === undefined ? '' : text(template.href, scope);
  return {
    ...(href ? { href } : {}),
    ...(template.background ? { background: template.background } : {}),
    content: asOne(resolveNode(template.content, scope)),
  };
}
