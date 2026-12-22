import { MediaFile } from '@kromatv/client/media';
import type { z } from 'zod';

export const HEVC = { codec: 'hevc', width: 3840, height: 2160, hdr: true, bitDepth: 10 };

export const FRENCH = {
  index: 1,
  codec: 'eac3',
  channels: 6,
  language: 'fre',
  title: 'VFF',
  default: true,
};

export const ENGLISH = { index: 2, codec: 'aac', channels: 2, language: 'eng', default: false };

/** A film's file, read in full, but for `over`. */
export function mediaFile(over: Partial<z.input<typeof MediaFile>> = {}): MediaFile {
  return MediaFile.parse({
    id: 'f1',
    relPath: 'Films/Dune (2021).mkv',
    container: 'mkv',
    durationMs: 9_300_000,
    size: 42_000_000_000,
    video: HEVC,
    audio: null,
    audioTracks: [FRENCH, ENGLISH],
    subtitles: [{ language: 'fre', codec: 'subrip' }],
    probed: true,
    ...over,
  });
}
