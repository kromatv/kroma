import type { GoogleCastLoad, GoogleCastTextTrack } from '@kromatv/core';
import type { CastSdk, SdkLoadRequest, SdkMediaInfo, SdkMetadata, SdkTrack } from './cast-sdk';

const UNDETERMINED_LANGUAGE = 'und';

function metadataOf(sdk: CastSdk, request: GoogleCastLoad): SdkMetadata {
  const metadata = new sdk.chrome.media.GenericMediaMetadata();
  metadata.title = request.title;
  if (request.subtitle !== null) {
    metadata.subtitle = request.subtitle;
  }
  if (request.image !== null) {
    metadata.images = [new sdk.chrome.Image(request.image)];
  }
  return metadata;
}

function textTrackOf(sdk: CastSdk, text: GoogleCastTextTrack): SdkTrack {
  const { media } = sdk.chrome;
  const track = new media.Track(text.id, media.TrackType.TEXT);
  track.trackContentId = text.url;
  track.trackContentType = 'text/vtt';
  track.subtype = media.TextTrackType.SUBTITLES;
  track.name = text.name;
  track.language = text.language ?? UNDETERMINED_LANGUAGE;
  return track;
}

function mediaInfoOf(sdk: CastSdk, request: GoogleCastLoad): SdkMediaInfo {
  const { media } = sdk.chrome;
  const info = new media.MediaInfo(request.url, request.contentType);
  info.streamType = media.StreamType.BUFFERED;
  info.metadata = metadataOf(sdk, request);
  info.customData = { itemId: request.itemId };
  if (request.durationSec !== null) {
    info.duration = request.durationSec;
  }
  if (request.textTracks.length > 0) {
    info.tracks = request.textTracks.map((text) => textTrackOf(sdk, text));
  }
  if (request.hls) {
    info.hlsSegmentFormat = media.HlsSegmentFormat.FMP4;
    info.hlsVideoSegmentFormat = media.HlsVideoSegmentFormat.FMP4;
  }
  return info;
}

/** The SDK's LOAD for `request`: buffered media that starts playing at its
 *  start, with its text tracks side-loaded and its fMP4 segments declared. */
export function loadRequestOf(sdk: CastSdk, request: GoogleCastLoad): SdkLoadRequest {
  const load = new sdk.chrome.media.LoadRequest(mediaInfoOf(sdk, request));
  load.autoplay = true;
  load.currentTime = request.startSec;
  load.activeTrackIds = request.activeTrackIds;
  return load;
}
