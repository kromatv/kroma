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
}

const UNKNOWN: Distance = { gap: Infinity, offCentre: Infinity };

const rectOf = (node: TreeNode): Rect | null => node.config.rect?.() ?? null;

function distanceTo(node: TreeNode, origin: Rect, move: Move): Distance {
  const rect = rectOf(node);
  if (rect === null) {
    return UNKNOWN;
  }
  return {
    gap: gapAcross(origin, rect, move),
    offCentre: Math.abs(centreAcross(origin, move) - centreAcross(rect, move)),
  };
}

const isCloser = (one: Distance, other: Distance): boolean =>
  one.gap < other.gap || (one.gap === other.gap && one.offCentre < other.offCentre);

function closestTo(origin: Rect, candidates: readonly TreeNode[], move: Move): TreeNode | null {
  let closest: TreeNode | null = null;
  let best = UNKNOWN;
  for (const candidate of candidates) {
    const distance = distanceTo(candidate, origin, move);
    if (isCloser(distance, best)) {
      closest = candidate;
      best = distance;
    }
  }
  return closest;
}

/**
 * The focusable under the first of `ahead` that holds any, nearest on screen to
 * `from` across the move: the one facing it, and among several the one whose
 * centre is closest. Null when `from` or every candidate cannot say where it
 * is, so the caller falls back on the order of the tree.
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
