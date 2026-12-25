import type { HlsMasterDeclaration, MediaItem } from '@kromatv/client/media';
import { audioTracksOf, FMP4_COPY_CODECS, masterNeedsAac } from '../../hevc/audio-support';
import { decodableAudioCodecs, decodableVideoCodecs } from '../../hevc/capabilities';
import { canDirectPlay } from '../../hevc/directplay';
import type { GoogleCastRung } from './rungs';

/** Which audio track a stream carries and which subtitle it shows: a catalog
 *  audio index and a catalog subtitle index. */
export interface GoogleCastChoice {
  audioIndex: number;
  subtitleIndex: number | null;
}

/** How a title reaches the TV: the file as it is, or the server's fMP4 remux. */
export type GoogleCastStream =
  | { kind: 'direct'; contentType: string }
  | { kind: 'remux'; aac: boolean; declaration: HlsMasterDeclaration };

const DIRECT_TYPES: Readonly<Record<string, string>> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/mp4',
  isom: 'video/mp4',
  webm: 'video/webm',
};

function directType(item: MediaItem, rung: GoogleCastRung): string | null {
  const type = DIRECT_TYPES[(item.container ?? '').toLowerCase()];
  if (!type || !canDirectPlay(item, rung.caps).canDirectPlay) {
    return null;
  }
  const tracks = audioTracksOf(item);
  const decodable = new Set(decodableAudioCodecs(rung.caps));
  return tracks.length === 1 && decodable.has(tracks[0]?.codec ?? '') ? type : null;
}

function remuxDeclaration(rung: GoogleCastRung, choice: GoogleCastChoice): HlsMasterDeclaration {
  return {
    videoCodecs: decodableVideoCodecs(rung.caps),
    copyCodecs: decodableAudioCodecs(rung.caps).filter((codec) => FMP4_COPY_CODECS.has(codec)),
    maxFrame: rung.maxFrame,
    cast: true,
    subtitle: choice.subtitleIndex === null ? undefined : String(choice.subtitleIndex),
  };
}

/** The stream to load on `rung`. The file goes as it is only from a container
 *  the Default Media Receiver demuxes, with one audio track the rung decodes;
 *  anything else is the remux, which carries one audio track and at most one
 *  subtitle. */
export function planStream(
  item: MediaItem,
  rung: GoogleCastRung,
  choice: GoogleCastChoice,
): GoogleCastStream {
  const contentType = directType(item, rung);
  if (contentType) {
    return { kind: 'direct', contentType };
  }
  return {
    kind: 'remux',
    aac: masterNeedsAac(item, rung.caps),
    declaration: remuxDeclaration(rung, choice),
  };
}
