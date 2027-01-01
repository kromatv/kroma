import type { KromaClient } from '@kromatv/client';
import type { HlsMasterDeclaration, MediaItem } from '@kromatv/client/media';
import {
  AVPLAY_HLS_CAPS,
  decodableAudioCodecs,
  decodableVideoCodecs,
  decoderMaxFrame,
  type PlaybackCapabilities,
  playsToSixSpeakers,
} from '@kromatv/core';

/** A title as an engine opens it over the server. */
export interface MasterOpening {
  client: Pick<KromaClient, 'media'>;
  item: MediaItem;
  startSec: number;
  rendition: number;
  capabilities?: PlaybackCapabilities;
  sound?: Pick<HlsMasterDeclaration, 'filter' | 'louder'>;
}

/** The master a native player opens. `decoders` are its own, where they are not
 * the ones of this device. */
export function playerMasterUrl(
  { client, item, startSec, rendition, capabilities, sound }: MasterOpening,
  decoders: PlaybackCapabilities | undefined = capabilities,
): string {
  return client.media.hlsMasterUrl(item.id, false, startSec, rendition, {
    ...sound,
    // Always declared: a server that is told nothing copies a codec this device may play as
    // silence.
    copyCodecs: decodableAudioCodecs(decoders),
    videoCodecs: decodableVideoCodecs(decoders),
    maxFrame: decoderMaxFrame(item, capabilities),
  });
}

/** The master AVPlay opens. */
export function avplayMasterUrl(opening: MasterOpening): string {
  return playerMasterUrl(opening, AVPLAY_HLS_CAPS);
}

/** The master a `<video>` opens. `isAac` asks for the renditions a browser that
 * cannot decode Dolby plays. */
export function pageMasterUrl({
  client,
  item,
  startSec,
  rendition,
  capabilities,
  isAac,
}: MasterOpening & { isAac: boolean }): string {
  return client.media.hlsMasterUrl(item.id, isAac, startSec, rendition, {
    copyCodecs: decodableAudioCodecs(),
    sixSpeakers: isAac && playsToSixSpeakers(),
    videoCodecs: decodableVideoCodecs(),
    maxFrame: decoderMaxFrame(item, capabilities),
  });
}
