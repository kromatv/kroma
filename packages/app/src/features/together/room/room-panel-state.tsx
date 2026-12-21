import type { MediaItem } from '@kromatv/client/media';
import type { Room } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';
import type { RoomStartFrom } from '#app/features/together/use-room-start.hook';
import { useLiveRoom } from '#app/features/together/room/use-live-room.hook';

/** What a player outside a room offers to watch together: `item`, from the
 *  player's moment. */
export interface RoomStartOffer extends RoomStartFrom {
  item: MediaItem;
}

/** Whether the room panel of the player around the caller is open, and the
 *  calls that open and close it. `offer` is what the panel starts a room on,
 *  while the person is in none. */
export interface RoomPanelState {
  open: boolean;
  offer: RoomStartOffer | null;
  show: () => void;
  hide: () => void;
  toggle: () => void;
}

const SHUT: RoomPanelState = {
  open: false,
  offer: null,
  show: () => undefined,
  hide: () => undefined,
  toggle: () => undefined,
};

const RoomPanelContext = createContext<RoomPanelState>(SHUT);

function offerOutside(room: Room | null, offer: RoomStartOffer | undefined): RoomStartOffer | null {
  return room ? null : (offer ?? null);
}

interface RoomPanelProviderProps {
  session: RoomSession | null;
  offer?: RoomStartOffer;
  children: ReactNode;
}

/** Holds whether the room panel of the player drawn in `children` is open: it
 *  opens on asking while the person is in the room of `session`, or, with
 *  `offer`, to start one while they are in none. */
export function RoomPanelProvider({ session, offer, children }: Readonly<RoomPanelProviderProps>) {
  const room = useLiveRoom(session);
  const live = room !== null;
  const offered = offerOutside(room, offer);
  const [asked, setAsked] = useState(false);
  const open = asked && (live || offered !== null);
  const state = useMemo(
    () => ({
      open,
      offer: offered,
      show: () => setAsked(true),
      hide: () => setAsked(false),
      toggle: () => setAsked(!open),
    }),
    [open, offered],
  );
  return <RoomPanelContext value={state}>{children}</RoomPanelContext>;
}

/** The room panel of the player around the caller: shut, and deaf to asking,
 *  outside a {@link RoomPanelProvider}. */
export function useRoomPanel(): RoomPanelState {
  return useContext(RoomPanelContext);
}
