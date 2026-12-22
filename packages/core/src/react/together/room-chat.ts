import type { UserId } from '@kromatv/client/accounts';
import type { Watcher } from '@kromatv/client/together';
import type { RoomChatFeed, RoomChatState, RoomSession } from '../../together';
import { useSyncExternalStore } from 'react';

const QUIET: RoomChatState = { entries: [], unread: 0, takenOver: 0 };

const SILENT: RoomChatFeed = {
  subscribe: () => () => undefined,
  snapshot: () => QUIET,
  read: () => undefined,
};

/** What is said in the room `session` watches in while it runs: nothing
 * without a session. */
export function useRoomChat(session: RoomSession | null): RoomChatState {
  const feed = session ? session.chat : SILENT;
  return useSyncExternalStore(feed.subscribe, feed.snapshot, feed.snapshot);
}

/** `said` when someone other than `viewer` said it, else null. */
export function fromOthers<T extends { by: Watcher }>(
  said: T | null | undefined,
  viewer: UserId | null,
): T | null {
  return said && said.by.userId !== viewer ? said : null;
}
