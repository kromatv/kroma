import { Box, ConfirmHost, FocusScope, style, useRequiredContext } from '@kromatv/ui/kit';
import {
  type ComponentType,
  createContext,
  type ReactNode,
  Suspense,
  startTransition,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { HomeConsentPrompt } from '#tv/shared/home-reach/home-consent-prompt.component';
import { UrgentNoticePrompt } from '#tv/shared/notifications/urgent-notice-prompt.component';
import { type Playing, playingKey } from '#tv/shared/playback/playing';

export interface PlayerDock {
  docked: Playing | null;
  dock: (playing: Playing, leave: () => void) => void;
  undock: () => void;
}

export interface PlayerSlotState extends Playing {
  docked: boolean;
}

const DockCtx = createContext<PlayerDock | null>(null);
const SlotCtx = createContext<PlayerSlotState | null>(null);

const SHOWN = style({ fill: true });
const DOCKED = style({ fill: true, opacity: 0 });

/** Holds the film whose player stays mounted behind the screens while its
 * picture plays in the system's picture-in-picture window. */
export function PlayerDockProvider({ children }: Readonly<{ children: ReactNode }>): ReactNode {
  const [docked, setDocked] = useState<Playing | null>(null);
  const value = useMemo<PlayerDock>(
    () => ({
      docked,
      dock: (playing, leave) =>
        startTransition(() => {
          setDocked(playing);
          leave();
        }),
      undock: () => setDocked(null),
    }),
    [docked],
  );
  return <DockCtx value={value}>{children}</DockCtx>;
}

/** The dock. `dock(playing, leave)` parks the player and runs `leave` in the same
 * commit, so there is no frame where the route is gone and the dock still empty,
 * which would unmount the player and close its window. */
export function usePlayerDock(): PlayerDock {
  return useRequiredContext(DockCtx, 'usePlayerDock outside a PlayerDockProvider');
}

/** The film the player screen is showing, the room it plays in if any, and
 * whether it is docked out of sight. */
export function usePlayerSlot(): PlayerSlotState {
  return useRequiredContext(SlotCtx, 'usePlayerSlot outside the player slot');
}

/** Where the film of the slot opens, in seconds, null while nobody has asked. */
export function useOpensAt(): number | null {
  return useContext(SlotCtx)?.startSec ?? null;
}

function SlotPrompt({ docked }: Readonly<{ docked: boolean }>) {
  return docked ? null : (
    <>
      <HomeConsentPrompt />
      <UrgentNoticePrompt />
    </>
  );
}

function SlotFrame({
  slot,
  Screen,
}: Readonly<{ slot: PlayerSlotState; Screen: ComponentType }>): ReactNode {
  const { docked } = slot;
  return (
    <Box
      style={docked ? DOCKED : SHOWN}
      pointerEvents={docked ? 'none' : 'auto'}
      accessibilityElementsHidden={docked}
    >
      <Suspense fallback={docked ? null : <Box fill bg="bg" />}>
        <FocusScope entryKey={playingKey(slot)} active={!docked} bridge={!docked}>
          <ConfirmHost>
            <Screen />
            <SlotPrompt docked={docked} />
          </ConfirmHost>
        </FocusScope>
      </Suspense>
    </Box>
  );
}

/** Where the player screen renders, on screen or docked: one tree position for
 * both, so expanding the window finds the same instance. A player route on top
 * wins over the dock and clears it. */
export function PlayerSlot({
  top,
  Screen,
}: Readonly<{ top: Playing | null; Screen: ComponentType }>): ReactNode {
  const { docked, undock } = usePlayerDock();
  useEffect(() => {
    if (top && docked) {
      undock();
    }
  }, [top, docked, undock]);
  const playing = top ?? docked;
  const slot = useMemo(
    () => (playing ? { ...playing, docked: top == null } : null),
    [playing, top],
  );
  if (!slot) {
    return null;
  }
  return (
    <SlotCtx value={slot}>
      <SlotFrame key={playingKey(slot)} slot={slot} Screen={Screen} />
    </SlotCtx>
  );
}
