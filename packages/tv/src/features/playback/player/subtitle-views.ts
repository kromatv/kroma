import type { KromaClient } from '@kromatv/client';
import type { ItemId, SubtitleTrack } from '@kromatv/client/media';
import type { DownloadedSub, SubtitleId } from '@kromatv/client/subtitles';
import { isTextSubtitle } from '@kromatv/core';

export interface SubView {
  index: number;
  language: string | null;
  url: string | null;
  label?: string;
  title?: string | null;
  forced?: boolean;
  subId?: SubtitleId;
  ai?: boolean;
}

// High enough that a generated track never collides with one of the film's.
const FIRST_GENERATED = 1000;

/** The tracks of the film the player can draw: the text ones, under the index the
 * file gives them. */
export function filmViews(
  client: KromaClient,
  itemId: ItemId,
  tracks: readonly SubtitleTrack[],
): SubView[] {
  return tracks
    .map(({ language, title, forced, codec }, index) => ({
      index,
      language,
      title,
      forced,
      url: isTextSubtitle(codec) ? client.media.subtitleUrl(itemId, index) : null,
    }))
    .filter((view) => view.url);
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
