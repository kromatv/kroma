import { qualityFrame, servedAudioFilter } from '@kromatv/core';
import type { VideoSource } from 'expo-video';
import { downloadCopyCodecs, mobileVideoCodecs, streamingVideoCodecs } from '#mobile/player/caps';
import { videoAt } from '../../../modules/film-file';
import type { EngineRig } from './types';

/** Where the title plays from: the download, the file itself, or the server's
 * master anchored at `anchorSec`. */
export function sourceUrl({ client, item, localUri, core }: EngineRig, anchorSec: number): string {
  if (localUri) {
    return videoAt(localUri);
  }
  if (core.mode === 'direct') {
    return client.media.streamUrl(item.id);
  }
  return client.media.hlsMasterUrl(item.id, core.forceAac, anchorSec, core.audioIndex, {
    ...servedAudioFilter(core.filter),
    videoCodecs: core.av1Refused ? mobileVideoCodecs() : streamingVideoCodecs(),
    copyCodecs: downloadCopyCodecs(),
    maxFrame: qualityFrame(item, core.quality),
    subtitle: core.subtitle ?? undefined,
  });
}

/** `uri` as the native player takes it, with what the lock screen says. */
export function nativeSource({ client, item }: EngineRig, uri: string): VideoSource {
  const { metadata } = item;
  return {
    uri,
    metadata: {
      title: metadata?.title ?? item.title,
      artist: item.showTitle ?? undefined,
      artwork: client.media.artwork.resolve(metadata?.posterUrl) ?? undefined,
    },
  };
}
