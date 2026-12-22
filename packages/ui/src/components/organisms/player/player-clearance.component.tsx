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

interface PlayerClearanceProps extends CoveredEdges {
  children: ReactNode;
}

/** Tells what a player draws over its picture how much of it the controls
 *  cover right now ({@link usePlayerClearance}): `top` and `bottom` px. A
 *  `<Player.Root>` does it by itself; a player with controls of its own wraps
 *  what it draws in this. */
function PlayerClearance({ top, bottom, children }: Readonly<PlayerClearanceProps>) {
  const clearance = useMemo(() => ({ top, bottom }), [top, bottom]);
  return <ClearanceContext value={clearance}>{children}</ClearanceContext>;
}

/** What the player drew over the picture: whether its controls are `shown`, how
 *  high they reach from the `bottom`, and the skip pill of an `intro`, `lift`
 *  above it. */
interface ControlsClearanceProps {
  shown: boolean;
  bottom: number;
  intro: { active: boolean } | undefined;
  lift: number;
  scale: number;
  children: ReactNode;
}

/** The {@link PlayerClearance} of a `<Player.Root>`. */
function ControlsClearance({
  shown,
  bottom,
  intro,
  lift,
  scale,
  children,
}: Readonly<ControlsClearanceProps>) {
  const top = shown ? px(scale, TOP_BAR_HEIGHT) : 0;
  const foot = intro?.active ? lift + SKIP_PILL : bottom;
  return (
    <PlayerClearance top={top} bottom={foot}>
      {children}
    </PlayerClearance>
  );
}

/** How much of the picture the controls of the player around it cover right
 *  now, for what a shell draws over the picture and keeps out of their way.
 *  Nothing outside a player. */
function usePlayerClearance(): CoveredEdges {
  return useContext(ClearanceContext);
}

export { ControlsClearance, type CoveredEdges, PlayerClearance, usePlayerClearance };
