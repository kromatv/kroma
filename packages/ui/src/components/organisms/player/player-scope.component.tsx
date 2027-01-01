import { createContext, type ReactNode, useContext } from 'react';
import { ControlledFocusMirror } from '#ui/lib/focus/controlled-focus-mirror.component';

const PlayerSlotContext = createContext(false);

/** What the Root renders around its parts: the context each part checks it sits
 *  in, and the focus mirror the chrome's own focus needs. */
function PlayerScope({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <PlayerSlotContext value={true}>
      <ControlledFocusMirror>{children}</ControlledFocusMirror>
    </PlayerSlotContext>
  );
}

function useSlot(part: string): null {
  const inRoot = useContext(PlayerSlotContext);
  if (!inRoot) {
    throw new Error(`<Player.${part}> must be a direct child of <Player.Root>`);
  }
  return null;
}

export { PlayerScope, useSlot };
