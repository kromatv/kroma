import type { KromaClient } from '@kromatv/client';
import type { HlsAudioFilter, MediaItem } from '@kromatv/client/media';
import {
  AVPLAY_HLS_CAPS,
  decodableAudioCodecs,
  decodableVideoCodecs,
  decoderMaxFrame,
  type PlaybackCapabilities,
} from '@kromatv/core';
import type { AudioFilterMode } from '@kromatv/ui';

/** A title as an engine opens it over the server. */
export interface MasterOpening {
  client: Pick<KromaClient, 'media'>;
  item: MediaItem;
  startSec: number;
  rendition: number;
  capabilities?: PlaybackCapabilities;
  filter?: HlsAudioFilter;
}

/** The master a native player opens. `decoders` are its own, where they are not
 * the ones of this device. */
export function playerMasterUrl(
  { client, item, startSec, rendition, capabilities, filter }: MasterOpening,
  decoders: PlaybackCapabilities | undefined = capabilities,
): string {
  return client.media.hlsMasterUrl(item.id, false, startSec, rendition, {
    filter,
    // Always declared: a server that is told nothing copies a codec this device may play as
    // silence.
    copyCodecs: decodableAudioCodecs(decoders),
    videoCodecs: decodableVideoCodecs(decoders),
    maxFrame: decoderMaxFrame(item, capabilities),
  });
}

const serverFilter = (mode: AudioFilterMode): HlsAudioFilter | undefined =>
  mode === 'standard' || mode === 'night' ? mode : undefined;

/** The master AVPlay opens. It has no sound filter of its own, so the server
 * applies `mode`, except `boost`, which it does not have. */
export function avplayMasterUrl(opening: MasterOpening, mode: AudioFilterMode): string {
  return playerMasterUrl({ ...opening, filter: serverFilter(mode) }, AVPLAY_HLS_CAPS);
}

/** The master a `<video>` opens. `isAac` asks for the renditions a browser that
 * cannot decode Dolby plays. */
export function pageMasterUrl({
  client,
  item,
  startSec,
  rendition,
  isAac,
}: MasterOpening & { isAac: boolean }): string {
  return client.media.hlsMasterUrl(item.id, isAac, startSec, rendition, {
    copyCodecs: decodableAudioCodecs(),
    videoCodecs: decodableVideoCodecs(),
  });
}
