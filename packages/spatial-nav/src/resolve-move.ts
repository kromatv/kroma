import { alignedIn, firstAmong } from './descent';
import type { Move } from './directions';
import type { FocusTree, TreeNode } from './focus-tree';
import { nearestAmong } from './nearest';

interface Step {
  readonly container: TreeNode;
  /** The container's child the move leaves, `from` itself or the branch above it. */
  readonly child: TreeNode;
  readonly from: TreeNode;
  readonly move: Move;
}

/** The node a move lands on from `from`: the nearest sibling holding something
 *  focusable, at the first container up the tree whose orientation answers that
 *  axis. Inside that sibling it is the child last left on, the child of the
 *  same column in a grid, or, under a `spatial` container, the focusable
 *  nearest on screen. Null when the move runs off the edge. */
export function resolveMove(tree: FocusTree, from: TreeNode, move: Move): TreeNode | null {
  let child = from;
  for (const container of tree.ancestorsOf(from)) {
    if (container.orientation === move.orientation) {
      const target = stepAcross(tree, { container, child, from, move });
      if (target !== null) {
        return target;
      }
    }
    child = container;
  }
  return null;
}

function childrenAhead(tree: FocusTree, { container, child, move }: Step): readonly TreeNode[] {
  const mirrored = move.orientation === 'horizontal' && container.config.rightToLeft === true;
  const { before, after } = tree.siblingsAround(child);
  return move.forward === mirrored ? before : after;
}

function alignedAmong(
  tree: FocusTree,
  ahead: readonly TreeNode[],
  column: number,
): TreeNode | null {
  for (const sibling of ahead) {
    const target = alignedIn(tree, sibling, column);
    if (target !== null) {
      return target;
    }
  }
  return null;
}

function stepAcross(tree: FocusTree, step: Step): TreeNode | null {
  const { container, child } = step;
  const ahead = childrenAhead(tree, step);
  const column = container.alignInGrid ? tree.activeChildOf(child)?.index : undefined;
  if (column !== undefined) {
    return alignedAmong(tree, ahead, column);
  }
  const nearest = container.config.spatial ? nearestAmong(tree, ahead, step) : null;
  return nearest ?? firstAmong(tree, ahead);
}
