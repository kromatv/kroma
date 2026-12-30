import type { HlsMasterDeclaration, MediaItem } from '@kromatv/client/media';
import { FMP4_COPY_CODECS, masterNeedsAac } from '../../hevc/audio-support';
import { decodableAudioCodecs, decodableVideoCodecs } from '../../hevc/capabilities';
import type { GoogleCastRung } from './rungs';

/** Which audio track a stream carries and which subtitle it shows: a catalog
 *  audio index and a catalog subtitle index. */
export interface GoogleCastChoice {
  audioIndex: number;
  subtitleIndex: number | null;
}

/** The server's fMP4 remux a TV is sent, whatever file the title comes from: a
 *  server follows and stops a TV by the segments it asks for, and learns
 *  nothing from one that reads a file far ahead of its picture. */
export interface GoogleCastStream {
  aac: boolean;
  declaration: HlsMasterDeclaration;
}

/** The stream to load on `rung`. It carries one audio track and at most one
 *  subtitle. */
export function planStream(
  item: MediaItem,
  rung: GoogleCastRung,
  choice: GoogleCastChoice,
): GoogleCastStream {
  const { caps, maxFrame } = rung;
  return {
    aac: masterNeedsAac(item, caps, choice.audioIndex),
    declaration: {
      videoCodecs: decodableVideoCodecs(caps),
      copyCodecs: decodableAudioCodecs(caps).filter((codec) => FMP4_COPY_CODECS.has(codec)),
      maxFrame,
      cast: true,
      subtitle: choice.subtitleIndex === null ? undefined : String(choice.subtitleIndex),
    },
  };
}
