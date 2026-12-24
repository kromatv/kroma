import {
  attachHlsRecovery,
  type BufferPlan,
  type FailureRoute,
  hlsBufferConfig,
  hlsRouteConfig,
  type StreamAddresses,
} from '@kromatv/core';
import { clearSource } from '#web/features/playback/engine/media-source';

export type HlsInstance = import('hls.js').default;

export interface HlsAttachment extends FailureRoute {
  v: HTMLVideoElement;
  url: string;
  plan: BufferPlan;
  addresses: StreamAddresses;
  hlsRef: { current: HlsInstance | null };
}

function startHls(Hls: typeof import('hls.js').default, attachment: HlsAttachment): void {
  const { v, url, plan, addresses, hlsRef, onGiveUp, onRefused } = attachment;
  if (!Hls.isSupported()) {
    v.src = url;
    return;
  }
  // startPosition 0 is relative to the anchored stream, not absolute.
  const hls = new Hls({
    enableWorker: true,
    lowLatencyMode: false,
    startPosition: 0,
    ...hlsBufferConfig(plan),
    ...hlsRouteConfig(addresses),
  });
  hlsRef.current = hls;
  attachHlsRecovery(Hls, hls, onGiveUp, onRefused);
  hls.loadSource(url);
  hls.attachMedia(v);
}

/** Plays an anchored master through hls.js, or through the element where there
 * is no MSE. The answer takes the engine off. */
export function attachHls(attachment: HlsAttachment): () => void {
  const { v, hlsRef } = attachment;
  let destroyed = false;
  void import('hls.js').then(({ default: Hls }) => {
    if (!destroyed) {
      startHls(Hls, attachment);
    }
  });
  return () => {
    destroyed = true;
    hlsRef.current?.destroy();
    hlsRef.current = null;
    clearSource(v);
  };
}
