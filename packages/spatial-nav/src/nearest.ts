import { preferredIn } from './descent';
import type { Move } from './directions';
import type { FocusTree, Rect, TreeNode } from './focus-tree';

function focusablesIn(tree: FocusTree, node: TreeNode): TreeNode[] {
  if (node.focusable) {
    return [node];
  }
  const preferred = preferredIn(tree, node);
  if (preferred !== undefined) {
    return [preferred];
  }
  return tree.childrenOf(node.id).flatMap((child) => focusablesIn(tree, child));
}

function gapAcross(a: Rect, b: Rect, move: Move): number {
  const [aStart, aSize, bStart, bSize] =
    move.orientation === 'vertical' ? [a.x, a.width, b.x, b.width] : [a.y, a.height, b.y, b.height];
  return Math.max(0, aStart - (bStart + bSize), bStart - (aStart + aSize));
}

function centreAcross(rect: Rect, move: Move): number {
  return move.orientation === 'vertical' ? rect.x + rect.width / 2 : rect.y + rect.height / 2;
}

interface Distance {
  readonly gap: number;
  readonly offCentre: number;
  /** How far ahead of the origin the rect starts and ends. */
  readonly near: number;
  readonly far: number;
}

const rectOf = (node: TreeNode): Rect | null => node.config.rect?.() ?? null;

function spanAhead(rect: Rect, origin: Rect, move: Move): Pick<Distance, 'near' | 'far'> {
  const [start, size, from, extent] =
    move.orientation === 'vertical'
      ? [rect.y, rect.height, origin.y, origin.height]
      : [rect.x, rect.width, origin.x, origin.width];
  return move.forward
    ? { near: start - from - extent, far: start + size - from - extent }
    : { near: from - start - size, far: from - start };
}

const distanceTo = (rect: Rect, origin: Rect, move: Move): Distance => ({
  gap: gapAcross(origin, rect, move),
  offCentre: Math.abs(centreAcross(origin, move) - centreAcross(rect, move)),
  ...spanAhead(rect, origin, move),
});

function lineOrder(one: Distance, other: Distance): number {
  if (one.near < other.near && one.far <= other.near) {
    return -1;
  }
  return other.near < one.near && other.far <= one.near ? 1 : 0;
}

function isCloser(one: Distance, other: Distance): boolean {
  const order = one.gap - other.gap || lineOrder(one, other) || one.offCentre - other.offCentre;
  return order < 0;
}

function closestTo(origin: Rect, candidates: readonly TreeNode[], move: Move): TreeNode | null {
  let closest: TreeNode | null = null;
  let best: Distance | null = null;
  for (const candidate of candidates) {
    const rect = rectOf(candidate);
    const distance = rect && distanceTo(rect, origin, move);
    if (distance && (best === null || isCloser(distance, best))) {
      closest = candidate;
      best = distance;
    }
  }
  return closest;
}

/**
 * The focusable under the first of `ahead` that holds any, nearest on screen to
 * `from` across the move: the one facing it, among several the one on the
 * closest line, and on that line the one whose centre is closest. Null when
 * `from` or every candidate cannot say where it is, so the caller falls back on
 * the order of the tree.
 */
export function nearestAmong(
  tree: FocusTree,
  ahead: readonly TreeNode[],
  { from, move }: { from: TreeNode; move: Move },
): TreeNode | null {
  const origin = rectOf(from);
  if (origin === null) {
    return null;
  }
  for (const sibling of ahead) {
    const candidates = focusablesIn(tree, sibling);
    if (candidates.length > 0) {
      return closestTo(origin, candidates, move);
    }
  }
  return null;
}
