import type { RoomSession } from '@kromatv/core';
import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';
import { useLiveRoom } from '#app/features/together/room/use-live-room.hook';

/** Whether the room panel of the player around the caller is open, and the
 *  calls that open and close it. */
export interface RoomPanelState {
  open: boolean;
  show: () => void;
  hide: () => void;
  toggle: () => void;
}

const SHUT: RoomPanelState = {
  open: false,
  show: () => undefined,
  hide: () => undefined,
  toggle: () => undefined,
};

const RoomPanelContext = createContext<RoomPanelState>(SHUT);

/** Holds whether the room panel of the player drawn in `children` is open: it
 *  opens on asking, and only while the person is in the room of `session`. */
export function RoomPanelProvider({
  session,
  children,
}: Readonly<{ session: RoomSession | null; children: ReactNode }>) {
  const live = useLiveRoom(session) !== null;
  const [asked, setAsked] = useState(false);
  const open = asked && live;
  const state = useMemo(
    () => ({
      open,
      show: () => setAsked(true),
      hide: () => setAsked(false),
      toggle: () => setAsked(!open),
    }),
    [open],
  );
  return <RoomPanelContext value={state}>{children}</RoomPanelContext>;
}

/** The room panel of the player around the caller: shut, and deaf to asking,
 *  outside a {@link RoomPanelProvider}. */
export function useRoomPanel(): RoomPanelState {
  return useContext(RoomPanelContext);
}
