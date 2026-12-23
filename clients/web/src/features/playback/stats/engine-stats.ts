// Live transport metrics from whichever MSE engine is playing the HLS master
// (Shaka Player or hls.js), plus a measured-FPS sampler.

import type { HlsInstance } from '#web/features/playback/engine/hls-engine';
import type { ShakaPlayerLike } from '#web/features/playback/engine/shaka-engine';

/** Every field is optional: hls.js exposes fewer than Shaka, and both are absent
 * on direct-play. */
export interface EngineLiveStats {
  streamBitrateKbps?: number;
  estBandwidthKbps?: number;
  stalls?: number;
  bufferingSec?: number;
  bytesDownloaded?: number;
  currentCodecs?: string;
}

function kbps(bitsPerSec: number | undefined): number | undefined {
  return bitsPerSec ? Math.round(bitsPerSec / 1000) : undefined;
}

function finite(n: number | undefined): number | undefined {
  return Number.isFinite(n) ? n : undefined;
}

function shakaStats(shaka: ShakaPlayerLike): EngineLiveStats | null {
  try {
    const s = shaka.getStats();
    return {
      streamBitrateKbps: kbps(s.streamBandwidth),
      estBandwidthKbps: kbps(s.estimatedBandwidth),
      stalls: finite(s.stallsDetected),
      bufferingSec: finite(s.bufferingTime),
      bytesDownloaded: s.bytesDownloaded || undefined,
      currentCodecs: s.currentCodecs || undefined,
    };
  } catch {
    return null; // Shaka throws from getStats() before the first load resolves
  }
}

function hlsStats(hls: HlsInstance): EngineLiveStats {
  const est = hls.bandwidthEstimate;
  const level = hls.levels?.[hls.currentLevel];
  return {
    streamBitrateKbps: kbps(level?.bitrate),
    estBandwidthKbps: Number.isFinite(est) && est > 0 ? kbps(est) : undefined,
  };
}

/** Null when neither engine is attached (direct-play / native HLS). */
export function readEngineStats(
  hls: HlsInstance | null,
  shaka: ShakaPlayerLike | null,
): EngineLiveStats | null {
  if (shaka) {
    return shakaStats(shaka);
  }
  if (hls) {
    return hlsStats(hls);
  }
  return null;
}

const MIN_SAMPLE_MS = 250;

interface FrameSample {
  frames: number;
  at: number;
}

function smoothedFps(
  fps: number | undefined,
  from: FrameSample,
  to: FrameSample,
): number | undefined {
  const rendered = to.frames - from.frames;
  if (rendered <= 0) {
    return fps;
  }
  const measured = rendered / ((to.at - from.at) / 1000);
  return fps === undefined ? measured : fps * 0.6 + measured * 0.4;
}

/**
 * A stateful frame-rate sampler: call it each poll tick with the `<video>`. It
 * returns undefined until two samples exist, is lightly smoothed, and holds its
 * last value while paused.
 */
export function makeFpsSampler(now: () => number = () => performance.now()) {
  let last: FrameSample | null = null;
  let fps: number | undefined;
  return (v: HTMLVideoElement | null): number | undefined => {
    const quality = v?.getVideoPlaybackQuality?.();
    if (!quality) {
      return fps;
    }
    const sample = { frames: quality.totalVideoFrames, at: now() };
    if (!last) {
      last = sample;
      return undefined;
    }
    if (sample.at - last.at >= MIN_SAMPLE_MS) {
      fps = smoothedFps(fps, last, sample);
      last = sample;
    }
    return fps;
  };
}
