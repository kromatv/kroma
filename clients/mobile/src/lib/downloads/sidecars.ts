import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { keepsFilmFiles } from '../../../modules/film-file';
import { mediaPath } from './paths';
import { takeSmallFile } from './small-file';
import type { DownloadEntry, OfflineSub } from './store';
import { fetchSubtitles } from './subtitles';

export interface Sidecars {
  posterPath?: string;
  subs: OfflineSub[];
  storyboard?: NonNullable<DownloadEntry['storyboard']>;
}

/** The pictures of a title's scrub bar, saved on the phone. Undefined while the
 *  server makes them, and when it cannot. */
export async function fetchStoryboard(
  client: KromaClient,
  item: MediaItem,
): Promise<DownloadEntry['storyboard']> {
  try {
    const manifest = await client.media.storyboard(item.id);
    if (!manifest || manifest === 'pending') {
      return undefined;
    }
    const spritePath = mediaPath(item.id, 'sb.img');
    await takeSmallFile(client.media.artwork.resolve(manifest.url) ?? manifest.url, spritePath);
    return { manifest, spritePath };
  } catch {
    return undefined;
  }
}

/** The poster a title's `.kmov` shows in Files, saved on the phone. Undefined when
 *  the title has none, for which the server draws an SVG no iPhone shows, and on a
 *  phone that keeps no such file. */
export async function fetchPoster(
  client: KromaClient,
  item: MediaItem,
): Promise<string | undefined> {
  if (!keepsFilmFiles) {
    return undefined;
  }
  const path = mediaPath(item.id, 'poster.img');
  const url = client.media.artwork.posterFor(item);
  const answer = await takeSmallFile(url, path).catch(() => null);
  return answer?.status === 200 && !answer.mimeType?.includes('svg') ? path : undefined;
}

export async function fetchSidecars(client: KromaClient, item: MediaItem): Promise<Sidecars> {
  const [subs, storyboard, posterPath] = await Promise.all([
    fetchSubtitles(client, item),
    fetchStoryboard(client, item),
    fetchPoster(client, item),
  ]);
  return { subs, storyboard, posterPath };
}
