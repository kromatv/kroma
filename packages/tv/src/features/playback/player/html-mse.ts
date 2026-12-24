import {
  attachHlsRecovery,
  type BufferPlan,
  type FailureRoute,
  hlsBufferConfig,
  hlsRouteConfig,
  type ShakaPlayable,
  startShakaMaster,
  type StreamAddresses,
} from '@kromatv/core';

type HlsInstance = import('hls.js').default;

/** The slice of the Shaka Player API this engine touches, typed structurally so
 * Shaka's generated namespace types stay out of the program (the web client's
 * video-engine does the same). */
export interface ShakaPlayerLike {
  attach(media: HTMLMediaElement): Promise<void>;
  load(uri: string, startTime?: number | null): Promise<void>;
  destroy(): Promise<void>;
  configure(config: Record<string, unknown>): boolean;
  retryStreaming(retryDelaySeconds?: number): boolean;
}

interface ShakaStatic {
  Player: { new (): ShakaPlayerLike & ShakaPlayable; isBrowserSupported(): boolean };
  polyfill: { installAll(): void };
}

export interface MseMasterOptions extends FailureRoute {
  video: HTMLVideoElement;
  url: string;
  fromSec: number;
  plan: BufferPlan;
  addresses: StreamAddresses;
  shaka: boolean;
  stale(): boolean;
  onShaka(player: ShakaPlayerLike): void;
  onHls(hls: HlsInstance): void;
  onNative(): void;
}

/**
 * Play an anchored master through MSE and hand the instance back, so the engine
 * can drive and destroy it. `fromSec` is the stream's own clock, not the film's.
 * What either library stops streaming on goes to the options' failure route. An
 * engine that ships neither library is handed back to `onNative`.
 */
export function attachMseMaster(opts: Readonly<MseMasterOptions>): void {
  if (opts.shaka) {
    attachShaka(opts);
    return;
  }
  attachHls(opts);
}

function attachShaka(opts: Readonly<MseMasterOptions>): void {
  // Spelled inline (not shakaAvailable()) so the legacy IIFE build, which
  // defines the global and inlines dynamic imports, folds this to `if (true)`
  // and drops the unreachable import below: Shaka never reaches a bundle
  // whose engines cannot run it.
  if ((globalThis as { __KROMA_LEGACY_TIER__?: boolean }).__KROMA_LEGACY_TIER__) {
    attachHls(opts);
    return;
  }
  void import('shaka-player/dist/shaka-player.compiled.js').then((mod) => {
    if (opts.stale()) {
      return;
    }
    const shaka = (mod as unknown as { default: ShakaStatic }).default;
    shaka.polyfill.installAll();
    // A TV Chromium Shaka rejects still plays the same master through hls.js.
    if (!shaka.Player.isBrowserSupported()) {
      attachHls(opts);
      return;
    }
    startShaka(shaka, opts);
  });
}

function startShaka(shaka: ShakaStatic, opts: Readonly<MseMasterOptions>): void {
  const player = new shaka.Player();
  opts.onShaka(player);
  void startShakaMaster(player, {
    media: opts.video,
    url: opts.url,
    startSec: opts.fromSec,
    plan: opts.plan,
    addresses: opts.addresses,
    route: opts,
    stale: () => opts.stale(),
  });
}

function attachHls(opts: Readonly<MseMasterOptions>): void {
  void import('hls.js').then(({ default: Hls }) => {
    if (opts.stale()) {
      return;
    }
    if (!Hls.isSupported()) {
      opts.onNative();
      return;
    }
    const hls = new Hls({
      enableWorker: true,
      lowLatencyMode: false,
      startPosition: opts.fromSec,
      ...hlsBufferConfig(opts.plan),
      ...hlsRouteConfig(opts.addresses),
    });
    opts.onHls(hls);
    attachHlsRecovery(Hls, hls, opts.onGiveUp, opts.onRefused);
    hls.loadSource(opts.url);
    hls.attachMedia(opts.video);
  });
}
