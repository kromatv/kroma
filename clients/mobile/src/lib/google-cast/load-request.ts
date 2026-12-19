import type { GoogleCastLoad, GoogleCastTextTrack } from '@kromatv/core';
import type { CastCustomData } from './custom-data';

/** One side-loaded text track, as the SDK's `MediaTrack` spells it. */
export interface CastTextTrack {
  id: number;
  type: 'text';
  subtype: 'subtitles';
  contentId: string;
  contentType: 'text/vtt';
  name: string;
  language?: string;
}

/** The media of a load, as the SDK's `MediaInfo` spells it, with the two HLS
 *  segment formats folded into `hls`. A field the load does not have is
 *  absent rather than undefined. */
export interface CastMediaInfo {
  contentUrl: string;
  contentType: string;
  hls: boolean;
  streamDuration?: number;
  metadata: { type: 'generic'; title: string; subtitle?: string; images?: { url: string }[] };
  mediaTracks?: CastTextTrack[];
  customData: CastCustomData;
}

/** A load, as the SDK's `MediaLoadRequest` spells it. */
export interface CastLoadRequest {
  autoplay: true;
  startTime: number;
  activeTrackIds?: number[];
  customData: CastCustomData;
  mediaInfo: CastMediaInfo;
}

function textTrackOf({ id, url, name, language }: GoogleCastTextTrack): CastTextTrack {
  return {
    id,
    type: 'text',
    subtype: 'subtitles',
    contentId: url,
    contentType: 'text/vtt',
    name,
    ...(language ? { language } : {}),
  };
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
    hls: load.hls,
    ...(load.durationSec ? { streamDuration: load.durationSec } : {}),
    metadata: metadataOf(load),
    ...(load.textTracks.length > 0 ? { mediaTracks: load.textTracks.map(textTrackOf) } : {}),
    customData: { itemId: load.itemId },
  };
}

/** The SDK request that plays `load` on the TV. */
export function loadRequestFor(load: GoogleCastLoad): CastLoadRequest {
  return {
    autoplay: true,
    startTime: load.startSec,
    ...(load.activeTrackIds.length > 0 ? { activeTrackIds: load.activeTrackIds } : {}),
    customData: { itemId: load.itemId },
    mediaInfo: mediaInfoOf(load),
  };
}
