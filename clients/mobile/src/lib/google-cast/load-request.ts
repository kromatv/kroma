import type { GoogleCastLoad } from '@kromatv/core';
import type { CastCustomData } from './custom-data';

/** The media of a load, as the SDK's `MediaInfo` spells it, without the
 *  formats every load has. A field the load does not have is absent rather than
 *  undefined. */
export interface CastMediaInfo {
  contentUrl: string;
  contentType: string;
  streamDuration?: number;
  metadata: { type: 'generic'; title: string; subtitle?: string; images?: { url: string }[] };
  customData: CastCustomData;
}

/** A load, as the SDK's `MediaLoadRequest` spells it. */
export interface CastLoadRequest {
  autoplay: true;
  startTime: number;
  customData: CastCustomData;
  mediaInfo: CastMediaInfo;
}

function metadataOf({ title, subtitle, image }: GoogleCastLoad): CastMediaInfo['metadata'] {
  return {
    type: 'generic',
    title,
    ...(subtitle ? { subtitle } : {}),
    ...(image ? { images: [{ url: image }] } : {}),
  };
}

function mediaInfoOf(load: GoogleCastLoad): CastMediaInfo {
  return {
    contentUrl: load.url,
    contentType: load.contentType,
    ...(load.durationSec ? { streamDuration: load.durationSec } : {}),
    metadata: metadataOf(load),
    customData: { itemId: load.itemId },
  };
}

/** The SDK request that plays `load` on the TV. */
export function loadRequestFor(load: GoogleCastLoad): CastLoadRequest {
  return {
    autoplay: true,
    startTime: load.startSec,
    customData: { itemId: load.itemId },
    mediaInfo: mediaInfoOf(load),
  };
}
