import type { KromaClient } from '@kromatv/client';
import {
  type ItemId,
  type ShownPictures,
  SubtitlePictures,
  type SubtitleTrack,
} from '@kromatv/client/media';
import { isTextSubtitle } from './subtitles';

const NTH = '{nth}';
const STREAMED_SEC = 60;

/** Where a subtitle track is read: a WebVTT, or with `pictures` the pictures of a
 * disc, that many seconds of the film in each file and `{nth}` in `url` for which
 * one. */
export interface SubtitleSource {
  url: string;
  pictures?: number;
}

/** Where the `index`th subtitle track of a film on the server is read, null when
 * no player here can draw it. */
export function subtitleSource(
  { media }: Pick<KromaClient, 'media'>,
  item: ItemId,
  { index, codec, pictures }: Pick<SubtitleTrack, 'codec' | 'pictures'> & { index: number },
): SubtitleSource | null {
  if (isTextSubtitle(codec)) {
    return { url: media.subtitleUrl(item, index) };
  }
  return pictures
    ? { url: media.subtitlePicturesUrl(item, index, STREAMED_SEC), pictures: STREAMED_SEC }
    : null;
}

/** The address of one stretch of a track of pictures, whose `url` says `{nth}`. */
export function stretchUrl(url: string, nth: number): string {
  return url.replace(NTH, String(nth));
}

/** The pictures one stretch of a track holds. Throws when `raw` is something else. */
export function parsePictures(raw: string): ShownPictures[] {
  return SubtitlePictures.parse(JSON.parse(raw)).shown;
}

/** What is on screen `t` seconds in, null when nothing is. */
export function picturesAt(shown: readonly ShownPictures[], t: number): ShownPictures | null {
  const ms = t * 1000;
  const last = shown.find(({ from }, at) => from <= ms && (shown[at + 1]?.from ?? Infinity) > ms);
  const isOver = last === undefined || last.pictures.length === 0 || ms >= (last.until ?? Infinity);
  return isOver ? null : last;
}
