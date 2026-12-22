import type { DeviceId } from '@kromatv/client';
import type { ItemId } from '@kromatv/client/media';
import { isGoogleCastRowId, type RoomSession } from '@kromatv/core';
import { useLiveSession } from '@kromatv/core/react';
import { type CastFailure, useCast } from '@kromatv/ui';

/** A title, and where its player stands in it. */
export interface PlayedAt {
  itemId: ItemId;
  positionMs: number;
}

/** Sends what the player of `session` plays to a screen, and answers why it
 *  could not. A television with KROMA goes on in the player's room, so this
 *  player stops there without leaving it; any other screen plays alone. */
export function usePlayOn(
  session: RoomSession | null,
): (receiverId: DeviceId, played: PlayedAt) => Promise<CastFailure | null> {
  const { playOn } = useCast();
  const live = useLiveSession(session);
  return async (receiverId, { itemId, positionMs }) => {
    const moving = isGoogleCastRowId(receiverId) ? null : live;
    const roomId = moving?.snapshot().room.id;
    const failure = await playOn(receiverId, itemId, { positionMs, roomId });
    if (!failure) {
      moving?.handOver();
    }
    return failure;
  };
}
