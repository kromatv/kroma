import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import type { DownloadedSub } from '@kromatv/client/subtitles';
import { isTextSubtitle } from '@kromatv/core';
import type { DownloadEntry } from '#mobile/lib/downloads';

const FIRST_GENERATED_INDEX = 1000;

/** A subtitle the player can fetch and draw. `nativeSource` names it to the
 * server, for the stream to carry it. */
export interface SubView {
  index: number;
  language: string | null;
  url: string;
  label?: string;
  title?: string | null;
  forced?: boolean;
  nativeSource?: string;
  generated?: boolean;
}

/** The subtitles a downloaded title kept on the device. */
export function downloadedTracks({ subs = [] }: DownloadEntry): SubView[] {
  return subs.map(({ path, ai, ...sub }) => ({ ...sub, url: path, generated: ai }));
}

function fileTracks(client: KromaClient, item: MediaItem): SubView[] {
  return item.subtitles.flatMap(({ language, title, forced, codec }, index) =>
    isTextSubtitle(codec)
      ? [
          {
            index,
            language,
            title,
            forced,
            nativeSource: String(index),
            url: client.media.subtitleUrl(item.id, index),
          },
        ]
      : [],
  );
}

function generatedTracks(client: KromaClient, generated: readonly DownloadedSub[]): SubView[] {
  return generated.map(({ id, language, label, url }, position) => ({
    index: FIRST_GENERATED_INDEX + position,
    language,
    label,
    url: client.media.artwork.resolve(url) ?? url,
    generated: true,
    nativeSource: `g:${id}`,
  }));
}

/** The subtitles of a streamed title: the text tracks of its file, at their
 * place in it, then the ones the server generated. */
export function streamedTracks(
  client: KromaClient,
  item: MediaItem,
  generated: readonly DownloadedSub[],
): SubView[] {
  return [...fileTracks(client, item), ...generatedTracks(client, generated)];
}
