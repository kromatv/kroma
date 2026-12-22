import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { px, TOP_BAR_HEIGHT } from './lib/metrics';

const SKIP_PILL = 72;

/** How much of the picture the player's controls cover right now, in pixels
 *  from its top and from its bottom: 0 while they are hidden. */
interface CoveredEdges {
  top: number;
  bottom: number;
}

const CLEAR: CoveredEdges = { top: 0, bottom: 0 };

const ClearanceContext = createContext(CLEAR);

/** What the player drew over the picture: whether its controls are `shown`, how
 *  high they reach from the `bottom`, and the skip pill of an `intro`, `lift`
 *  above it. */
interface PlayerClearanceProps {
  shown: boolean;
  bottom: number;
  intro: { active: boolean } | undefined;
  lift: number;
  scale: number;
  children: ReactNode;
}

/** Tells what is drawn over the picture of a player how much of it the controls
 *  cover ({@link usePlayerClearance}). */
function PlayerClearance({
  shown,
  bottom,
  intro,
  lift,
  scale,
  children,
}: Readonly<PlayerClearanceProps>) {
  const top = shown ? px(scale, TOP_BAR_HEIGHT) : 0;
  const foot = intro?.active ? lift + SKIP_PILL : bottom;
  const clearance = useMemo(() => ({ top, bottom: foot }), [top, foot]);
  return <ClearanceContext value={clearance}>{children}</ClearanceContext>;
}

/** How much of the picture the controls of the player around it cover right
 *  now, for what a shell draws over the picture and keeps out of their way.
 *  Nothing outside a `<Player.Root>`. */
function usePlayerClearance(): CoveredEdges {
  return useContext(ClearanceContext);
}

export { type CoveredEdges, PlayerClearance, usePlayerClearance };
