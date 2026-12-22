import type { UserId } from '@kromatv/client/accounts';
import type { Reaction } from '@kromatv/client/together';
import type { Translate } from '@kromatv/i18n';
import type { RoomEntry, RoomMessage, RoomReaction, RoomSession } from '../../together';
import { useEffect, useState } from 'react';
import { fromOthers, useRoomChat } from './room-chat';

const MOST = 8;

function useSaidSince(session: RoomSession | null): RoomEntry[] {
  const { entries, takenOver } = useRoomChat(session);
  const [shown] = useState(() => entries.at(-1)?.id ?? 0);
  return entries.filter(({ id }) => id > Math.max(shown, takenOver));
}

/** A reaction on its way up the picture: `label` says who sent it, and `name`
 * is what to draw under it, left out of the viewer's own (PLAY-162). */
export interface ReactionShown {
  id: number;
  kind: Reaction;
  label: string;
  name?: string;
}

/** Who watches a room, how long each reaction floats, and the words for it. */
export interface ReactionsWatched {
  viewer: UserId | null;
  shownMs: number;
  t: Translate;
}

/** The reactions sent in the room `session` watches in since the caller showed
 * and since `session` runs, each for `shownMs`, the eight latest at most. */
export function useRoomReactions(
  session: RoomSession | null,
  { viewer, shownMs, t }: ReactionsWatched,
): ReactionShown[] {
  const [settled, setSettled] = useState(0);
  const floating = useSaidSince(session).filter(
    (entry): entry is RoomReaction => entry.kind === 'reaction' && entry.id > settled,
  );
  const oldest = floating[0];
  useEffect(() => {
    if (!oldest) {
      return undefined;
    }
    const timer = setTimeout(() => setSettled(oldest.id), oldest.atMs + shownMs - Date.now());
    return () => clearTimeout(timer);
  }, [oldest, shownMs]);
  return floating.slice(-MOST).map(({ id, by, reaction }) => ({
    id,
    kind: reaction,
    label: t('together.reacted', {
      name: by.name,
      reaction: t(`together.reactionName.${reaction}`),
    }),
    name: by.userId === viewer ? undefined : by.name,
  }));
}

/** The last message someone other than `viewer` wrote in the room `session`
 * watches in since the caller showed and since `session` runs, or null. */
export function useRoomMessage(
  session: RoomSession | null,
  viewer: UserId | null,
): RoomMessage | null {
  const messages = useSaidSince(session).filter(
    (entry): entry is RoomMessage => entry.kind === 'message',
  );
  return fromOthers(messages.at(-1), viewer);
}
