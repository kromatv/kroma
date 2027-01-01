import type { AudioTrack } from '@kromatv/client/media';
import type { PlaybackMode } from '@kromatv/client/playback';
import {
  decodableVideoCodecs,
  type EngineDecision,
  type FailureRoute,
  itemBufferPlan,
  type PictureQuality,
  playsToSixSpeakers,
  streamAddresses,
  type WaitReason,
} from '@kromatv/core';
import type { WebEnginePref } from '#web/features/playback/engine/engine-pref';
import { attachHls, type HlsInstance } from '#web/features/playback/engine/hls-engine';
import { playUrl } from '#web/features/playback/engine/media-source';
import type { ReadMaster } from '#web/features/playback/engine/read-master';
import { attachShaka, type ShakaPlayerLike } from '#web/features/playback/engine/shaka-engine';
import type { StreamFailure } from '#web/features/playback/engine/stream-failure';
import type { MovieView } from '#web/shared/lib/connection/api';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';

/** What a seek did: nothing without an element, moved the element there is
 * (`inPlace`), or opened the stream again at the target, which mounts a new
 * element (`reanchor`). */
export type SeekRoute = 'none' | 'inPlace' | 'reanchor';

/** Where a viewing opens when something other than the stored progress decides
 * it, such as a room: at `atSec`, paused until something asks it to play. */
export interface HeldStart {
  atSec: number;
}

export interface VideoPlayback {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  playing: boolean;
  waiting: boolean;
  waitReason: WaitReason | null;
  failure: StreamFailure | null;
  mode: PlaybackMode;
  ready: boolean;
  cur: number;
  dur: number;
  bufEnd: number;
  volume: number;
  muted: boolean;
  rate: number;
  fs: boolean;
  useHls: boolean;
  nativeSource: boolean;
  enginePref: WebEnginePref;
  setEnginePref: (p: WebEnginePref) => void;
  pictureQuality: PictureQuality;
  setPictureQuality: (quality: PictureQuality) => void;
  audioTracks: AudioTrack[];
  audioIndex: number;
  setAudio: (index: number) => void;
  anchor: number;
  /** Names the `<video>` the stream plays in: a new value is a new element. */
  mounted: string;
  /** Where the element's clock starts on the title's: the keyframe the server
   * cut at, which is at or before the `anchor` that was asked for. */
  baseSec: number;
  aac: boolean;
  hlsRef: { current: HlsInstance | null };
  shakaRef: { current: ShakaPlayerLike | null };
  togglePlay: () => void;
  play: () => void;
  pause: () => void;
  skip: (delta: number) => void;
  seekTo: (absSec: number) => SeekRoute;
  /** Hears where on the seek bar the viewer points, before any jump there. */
  aimAt: (absSec: number | null) => void;
  getPosition: () => number;
  setVol: (val: number) => void;
  toggleMute: () => void;
  applyRate: (r: number) => void;
  toggleFullscreen: () => void;
}

/** `onGiveUp` is called when an engine has failed past its own recovery, so the
 * caller can re-anchor onto a fresh stream at wherever the picture froze. */
export interface AttachSourceOptions extends FailureRoute {
  v: HTMLVideoElement;
  item: MovieView;
  decision: EngineDecision;
  useNativeHls: boolean;
  useShaka: boolean;
  startSec: number;
  audioRel: number;
  master?: ReadMaster | null;
  hlsRef: { current: HlsInstance | null };
  shakaRef: { current: ShakaPlayerLike | null };
  setUseHls: (b: boolean) => void;
  setReady: (b: boolean) => void;
}

function seekToAnchor(v: HTMLVideoElement, startSec: number): void {
  if (startSec <= 0.5) {
    return;
  }
  const apply = () => {
    if (Math.abs(v.currentTime - startSec) > 1) {
      try {
        v.currentTime = startSec;
      } catch {
        // Not ready yet; retried by the loadedmetadata listener below.
      }
    }
  };
  if (v.readyState >= 1) {
    apply();
  } else {
    v.addEventListener('loadedmetadata', apply, { once: true });
  }
}

/**
 * Point the media element at the right source: plain direct-play for a compatible
 * single-audio MP4, otherwise the HLS stream anchored at `startSec` with the
 * chosen audio (`audioRel`) muxed in. A resume / seek / language change re-attaches
 * (the parent remounts the element); there is no in-place audio switch.
 */
export function attachMediaSource(
  opts: AttachSourceOptions,
  webRuntime: Pick<WebRuntime, 'client'>,
): () => void {
  const { v, item, decision, startSec } = opts;
  const { media, route } = webRuntime.client;
  const direct = decision.kind === 'direct';
  opts.setReady(false);
  opts.setUseHls(!direct);

  if (direct) {
    const detach = playUrl(v, media.streamUrl(item.id));
    seekToAnchor(v, startSec);
    return detach;
  }

  // Sized from this title's bitrate: a flat goal in seconds asks a remux for gigabytes, and the
  // browser evicts it all.
  const plan = itemBufferPlan(item);
  const addresses = streamAddresses(route);
  const url = media.hlsMasterUrl(item.id, decision.aacMaster, startSec, opts.audioRel, {
    videoCodecs: decodableVideoCodecs(),
    sixSpeakers: decision.aacMaster && playsToSixSpeakers(),
    maxFrame: decision.maxFrame,
  });
  // An explicit Shaka pick wins, on Safari too.
  if (opts.useShaka) {
    return attachShaka({ ...opts, url, plan, addresses });
  }
  return opts.useNativeHls ? playUrl(v, url) : attachHls({ ...opts, url, plan, addresses });
}
