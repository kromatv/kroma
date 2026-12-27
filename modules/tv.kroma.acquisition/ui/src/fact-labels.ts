import type { AudioCodec, HdrFormat, Resolution, Source, VideoCodec } from './rules-schemas';

const LABEL: Record<Resolution | Source | VideoCodec | HdrFormat | AudioCodec, string> = {
  Sd: 'SD',
  R720: '720p',
  R1080: '1080p',
  R2160: '2160p',
  Remux: 'Remux',
  BluRay: 'Blu-ray',
  WebDl: 'WEB-DL',
  WebRip: 'WEBRip',
  Hdtv: 'HDTV',
  Dvd: 'DVD',
  Cam: 'CAM',
  Hevc: 'HEVC',
  H264: 'H.264',
  Av1: 'AV1',
  Vp9: 'VP9',
  Xvid: 'Xvid',
  hdr10: 'HDR10',
  hdr10Plus: 'HDR10+',
  dolbyVision: 'Dolby Vision',
  hlg: 'HLG',
  trueHd: 'TrueHD',
  dtsX: 'DTS:X',
  dtsHdMa: 'DTS-HD MA',
  dtsHd: 'DTS-HD',
  dts: 'DTS',
  eac3: 'E-AC3',
  ac3: 'AC3',
  aac: 'AAC',
  flac: 'FLAC',
  opus: 'Opus',
  pcm: 'PCM',
  mp3: 'MP3',
};

const QUALITY_SOURCE = new Map<string | undefined, string>([
  ['remux', 'Remux'],
  ['bluray', 'Blu-ray'],
  ['webdl', 'WEB-DL'],
  ['webrip', 'WEBRip'],
  ['hdtv', 'HDTV'],
  ['sdtv', 'SDTV'],
  ['dvd', 'DVD'],
  ['cam', 'CAM'],
]);

const QUALITY_RESOLUTION = new Map<string | undefined, string>([
  ['cam', 'SD'],
  ['sdtv', 'SD'],
  ['dvd', 'SD'],
  ['sd', 'SD'],
  ['720p', '720p'],
  ['1080p', '1080p'],
  ['2160p', '2160p'],
]);

export function factLabel(value: string): string {
  return LABEL[value as keyof typeof LABEL] ?? value;
}

/** How a quality id is written for a person: `webdl-1080p` as `WEB-DL 1080p`,
 *  and `unknown-720p` as the resolution alone. A quality naming neither a
 *  source nor a resolution has nothing to write, so it comes back null and the
 *  caller names it in the reader's language. */
export function qualityLabel(quality: string): string | null {
  const [head, tail] = quality.split('-');
  const resolution = qualityResolution(quality);
  const source = QUALITY_SOURCE.get(head);
  if (!source) {
    return resolution;
  }
  return resolution === null || tail === undefined ? source : `${source} ${resolution}`;
}

/** The resolution a quality sits at, including the sources that only ever
 *  existed in standard definition. Null when the id names none. */
export const qualityResolution = (quality: string): string | null =>
  QUALITY_RESOLUTION.get(quality.split('-').at(-1)) ?? null;
