import { useState } from 'react';
import { firstEnabled, type MenuLevel } from './menu-tree';

/** The menus a panel has open, outermost first: each level after the first is
 *  the submenu of the row the one before it has active. */
function levelsAlong(root: MenuLevel, actives: readonly number[]): MenuLevel[] {
  const levels = [root];
  for (const index of actives.slice(0, -1)) {
    const next = levels.at(-1)?.rows[index]?.submenu;
    if (!next) {
      break;
    }
    levels.push(next);
  }
  return levels;
}

/** Which row is active on each open level of a pointer's panel, -1 for none
 *  yet, and the moves between them. */
function usePanelLevels(root: MenuLevel) {
  const [actives, setActives] = useState<readonly number[]>(() => [firstEnabled(root.rows)]);
  const levels = levelsAlong(root, actives);
  const deepest = levels.length - 1;
  const level = levels[deepest] ?? root;
  const upTo = (depth: number, index: number) => [...actives.slice(0, depth), index];
  return {
    levels,
    level,
    actives,
    deepest,
    activeAt: (depth: number) => actives[depth] ?? -1,
    highlight: (depth: number, index: number) => setActives(upTo(depth, index)),
    open: (depth: number, index: number, first: number) =>
      setActives([...upTo(depth, index), first]),
    pop: () => setActives(actives.slice(0, deepest)),
  };
}

type PanelLevels = ReturnType<typeof usePanelLevels>;

export type { PanelLevels };
export { usePanelLevels };
