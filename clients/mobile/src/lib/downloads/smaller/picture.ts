import type { MediaItem } from '@kromatv/client/media';

/** The bytes of the file a title plays by default, null when nobody measured it. */
export function sourceBytes(item: MediaItem): number | null {
  const file = item.files.find((held) => held.id === item.defaultFileId) ?? item.files[0];
  return file?.size ?? null;
}

/** The title as its smaller download holds it: a picture in `codec`, of a size
 * the server chose. */
export function withSmallPicture(item: MediaItem, codec = 'av1'): MediaItem {
  const video = item.video && { ...item.video, codec, width: null, height: null };
  return { ...item, video };
}
