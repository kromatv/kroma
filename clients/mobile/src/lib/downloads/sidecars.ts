import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { isTextSubtitle } from '@kromatv/core';
import * as FileSystem from 'expo-file-system/legacy';
import { mediaPath } from './paths';
import type { DownloadEntry, OfflineSub } from './store';

export interface Sidecars {
  subs: OfflineSub[];
  storyboard?: NonNullable<DownloadEntry['storyboard']>;
}

async function fetchSubs(client: KromaClient, item: MediaItem): Promise<OfflineSub[]> {
  const subs: OfflineSub[] = [];
  for (const [index, sub] of item.subtitles.entries()) {
    // Image subtitles (PGS, DVD) have no text to take offline.
    if (!isTextSubtitle(sub.codec)) {
      continue;
    }
    const path = mediaPath(item.id, `e${index}.vtt`);
    try {
      await FileSystem.downloadAsync(client.media.subtitleUrl(item.id, index), path);
      subs.push({ index, language: sub.language, title: sub.title, forced: sub.forced, path });
    } catch {
      // Track unavailable offline.
    }
  }
  try {
    const generated = await client.subtitles.downloaded(item.id);
    for (const [i, gen] of generated.entries()) {
      const path = mediaPath(item.id, `g${i}.vtt`);
      await FileSystem.downloadAsync(client.media.artwork.resolve(gen.url) ?? gen.url, path);
      // Past the embedded tracks, so the two sets of indices never collide.
      subs.push({ index: 1000 + i, language: gen.language, label: gen.label, ai: true, path });
    }
  } catch {
    // No generated subtitles offline.
  }
  return subs;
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
    await FileSystem.downloadAsync(
      client.media.artwork.resolve(manifest.url) ?? manifest.url,
      spritePath,
    );
    return { manifest, spritePath };
  } catch {
    return undefined;
  }
}

export async function fetchSidecars(client: KromaClient, item: MediaItem): Promise<Sidecars> {
  const [subs, storyboard] = await Promise.all([
    fetchSubs(client, item),
    fetchStoryboard(client, item),
  ]);
  return { subs, storyboard };
}
