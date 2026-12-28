import { useState } from 'react';
import { firstEnabled, levelsAlong, type MenuLevel } from './menu-tree';

/** Which row is active on each open level of a pointer's panel, -1 for none
 *  yet, and the moves between them. */
function usePanelLevels(root: MenuLevel) {
  const [actives, setActives] = useState<readonly number[]>(() => [firstEnabled(root.rows)]);
  const { levels, level } = levelsAlong(root, actives.slice(0, -1));
  const deepest = levels.length - 1;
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
