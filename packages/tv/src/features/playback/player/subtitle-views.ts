import type { KromaClient } from '@kromatv/client';
import type { ItemId, SubtitleTrack } from '@kromatv/client/media';
import type { DownloadedSub, SubtitleId } from '@kromatv/client/subtitles';
import { subtitleSource } from '@kromatv/core';

export interface SubView {
  index: number;
  language: string | null;
  url: string | null;
  label?: string;
  title?: string | null;
  forced?: boolean;
  pictures?: number;
  subId?: SubtitleId;
  ai?: boolean;
}

// High enough never to meet one of the film's tracks.
const FIRST_GENERATED = 1000;

/** The tracks of the film the player can draw, under the index the file gives
 * them. */
export function filmViews(
  client: KromaClient,
  itemId: ItemId,
  tracks: readonly SubtitleTrack[],
): SubView[] {
  return tracks.flatMap(({ language, title, forced, ...track }, index) => {
    const source = subtitleSource(client, itemId, { index, ...track });
    return source ? [{ index, language, title, forced, ...source }] : [];
  });
}

export function generatedViews(client: KromaClient, subs: readonly DownloadedSub[]): SubView[] {
  return subs.map(({ id, language, label, url }, i) => ({
    index: FIRST_GENERATED + i,
    language,
    url: client.media.artwork.resolve(url) ?? url,
    label,
    subId: id,
    ai: true,
  }));
}
