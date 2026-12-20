import type { KromaClient } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import type { MediaItem } from '@kromatv/client/media';
import type { Room, Watcher } from '@kromatv/client/together';
import { resumeSeconds } from '@kromatv/core';

/** The people of `people` that `values` names, in the list's order. */
export function invitedOf(people: readonly Watcher[], values: readonly string[]): UserId[] {
  return people.filter(({ userId }) => values.includes(userId)).map(({ userId }) => userId);
}

/** Start a room on `item` with `invite`, from where the viewer stopped, or
 *  from the beginning when there is nothing to resume. */
export async function startRoom(
  client: Pick<KromaClient, 'playback' | 'together'>,
  item: MediaItem,
  invite: readonly UserId[],
): Promise<Room> {
  const progress = await client.playback.itemProgress(item.id).catch(() => null);
  const positionMs = Math.round(resumeSeconds(progress, item.durationMs) * 1000);
  return client.together.start({ itemId: item.id, invite: [...invite], positionMs });
}
