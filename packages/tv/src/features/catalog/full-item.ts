import type { KromaClient } from '@kromatv/client';
import type { MediaCard, MediaItem } from '@kromatv/client/media';
import { useRef } from 'react';
import { askWhereLeft } from '#tv/shared/playback/where-left';
import { useAnswer } from '#tv/shared/use-answer.hook';
import { type TvNav, useClient, useNav } from '#tv/shared/navigation/router';

const UNSEEN_WAIT_MS = 100;

const isFullItem = (title: MediaCard): title is MediaItem => 'files' in title;

/** The playable item behind a catalogue card: the card itself when it already is
 * one, else one `GET /api/items/:id`, shared with any request for it in flight. */
export function fullItem(client: KromaClient, title: MediaCard): Promise<MediaItem> {
  return isFullItem(title) ? Promise.resolve(title) : client.media.item(title.id);
}

/** Has the page of a film the viewer may open next made before they do, with what
 * the server says of it. */
export function expectFilm(nav: Pick<TvNav, 'expect'>, client: KromaClient, item: MediaCard): void {
  nav.expect('movie', { item }, () => fullItem(client, item).then((full) => ({ item: full })));
}

/** {@link fullItem} as state: null until the item lands, and whenever it cannot. */
export function useFullItem(title: MediaCard): MediaItem | null {
  const { value } = useAnswer(fullItem, title);
  return isFullItem(title) ? title : value;
}

/** Opens the player on a catalogue title, where the viewer left it, unless they
 * leave the screen meanwhile. It fetches what it plays first when the card does
 * not carry it. */
export function usePlayTitle(): (title: MediaCard) => void {
  const client = useClient();
  const nav = useNav();
  const isOpening = useRef(false);
  return (title: MediaCard) => {
    if (isOpening.current) {
      return;
    }
    isOpening.current = true;
    Promise.all([fullItem(client, title), askWhereLeft(client, title, UNSEEN_WAIT_MS)])
      .then(
        ([item, startSec]) => nav.goFromHere('player', { item, startSec: startSec ?? undefined }),
        () => undefined,
      )
      .finally(() => {
        isOpening.current = false;
      });
  };
}
