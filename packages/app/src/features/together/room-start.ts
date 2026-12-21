import type { KromaClient } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import type { MediaItem } from '@kromatv/client/media';
import type { Room } from '@kromatv/client/together';
import { resumeSeconds } from '@kromatv/core';

/** Who a room starts with, and `at`, the moment it starts from in
 *  milliseconds, read as it starts: the player's own, for a room started
 *  over what is playing. */
export interface RoomStartPicks {
  invite: readonly UserId[];
  at?: () => number;
}

type StartClient = Pick<KromaClient, 'playback' | 'together'>;

async function resumedMs(client: StartClient, item: MediaItem): Promise<number> {
  const progress = await client.playback.itemProgress(item.id).catch(() => null);
  return resumeSeconds(progress, item.durationMs) * 1000;
}

/** Start a room on `item` with the people `picks` invites, from its `at`, or
 *  else from where the viewer stopped, or from the beginning when there is
 *  nothing to resume. */
export async function startRoom(
  client: StartClient,
  item: MediaItem,
  { invite, at }: RoomStartPicks,
): Promise<Room> {
  const positionMs = Math.round(at ? at() : await resumedMs(client, item));
  return client.together.start({ itemId: item.id, invite: [...invite], positionMs });
}
