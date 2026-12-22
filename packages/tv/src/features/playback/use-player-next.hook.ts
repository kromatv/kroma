import { apiErrorText, type KromaClient } from '@kromatv/client';
import type { ItemId, MediaItem } from '@kromatv/client/media';
import type { Room } from '@kromatv/client/together';
import { type RoomNext, useRoomNext } from '@kromatv/core/react';
import { type CreditsCardItem, UP_NEXT_ART_W, type UpNext, useT, useUpNext } from '@kromatv/ui';
import { toast } from '@kromatv/ui/kit';
import { useEffect, useRef, useState } from 'react';
import { usePlayerRoom } from '#tv/features/playback/room/player-room';
import type { DockedPlayer } from '#tv/features/playback/use-docked-player.hook';
import { useClient } from '#tv/shared/navigation/router';
import { playingIn } from '#tv/shared/together/playing-in';

/** What a television's player goes on to: the card for the next episode, null
 *  without one, what the up-next sheet and the end of the title offer, and how
 *  it gets there. */
export interface PlayerNext extends RoomNext {
  card: CreditsCardItem | null;
  up: UpNext;
}

/** The wide still of `item`, or its poster without one. */
export function stillOf(client: KromaClient, item: MediaItem): string | null {
  const { artwork } = client.media;
  return artwork.backdropFor(item, UP_NEXT_ART_W) ?? artwork.posterFor(item, UP_NEXT_ART_W);
}

function cardOf(client: KromaClient, next: MediaItem): CreditsCardItem {
  const numbered = next.season != null && next.episode != null;
  return {
    title: next.episodeTitle ?? next.title,
    subtitle: numbered ? `S${next.season} E${next.episode}` : undefined,
    posterUrl: stillOf(client, next),
  };
}

function useFollowing(client: KromaClient, itemId: ItemId): MediaItem[] {
  const [following, setFollowing] = useState<MediaItem[]>([]);
  useEffect(() => {
    let cancelled = false;
    client.playback
      .following(itemId)
      .then((list) => !cancelled && setFollowing(list))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [client, itemId]);
  return following;
}

/** How the player of `item` goes on to another title, as `useRoomNext` says:
 *  through `moves`, one title at a time, and in a room with everyone. Mounted
 *  once for each title. */
export function usePlayerNext(item: MediaItem, moves: Pick<DockedPlayer, 'swap'>): PlayerNext {
  const client = useClient();
  const t = useT();
  const room = usePlayerRoom();
  const following = useFollowing(client, item.id);
  const up = useUpNext(client, t, item, following);
  const gone = useRef(false);
  const alone = (itemId: ItemId) => {
    const full = up.byId.get(itemId);
    if (full && !gone.current) {
      gone.current = true;
      moves.swap({ item: full });
    }
  };
  const follow = (moved: Room) => {
    playingIn(client, moved).then(moves.swap, (error: unknown) =>
      toast({ message: apiErrorText(error, t('error.serverBody')), icon: 'alert-triangle' }),
    );
  };
  const next = following[0] ?? null;
  const goOn = useRoomNext(room?.session ?? null, { itemId: item.id, next, alone, follow });
  return { ...goOn, card: next && cardOf(client, next), up };
}
