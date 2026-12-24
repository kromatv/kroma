import {
  type BufferPlan,
  type FailureRoute,
  recoverMse,
  resolveMasterStart,
  type StreamAddresses,
} from '@kromatv/core';
import { joinsHlsNearItsEnd } from '#tv/features/playback/player/detect-tv-env';
import {
  onceCanPlay,
  seekOnceOnMetadata,
  startStreamAt,
} from '#tv/features/playback/player/html-events';
import { attachMseMaster, type ShakaPlayerLike } from '#tv/features/playback/player/html-mse';

type HlsInstance = import('hls.js').default;

interface StreamOptions {
  video: HTMLVideoElement;
  plan: BufferPlan;
  addresses: StreamAddresses;
  /** Drives an MSE master through Shaka Player rather than hls.js. */
  shaka: boolean;
  /** Bypasses MSE for the element's own HLS stack. */
  forceNativeHls: boolean;
  route: FailureRoute;
}

/** What a `<video>` element is playing: the master it was given, the MSE library
 * that feeds it, and what is still armed on the element for that source. */
export class HtmlStream {
  private readonly video: HTMLVideoElement;
  private readonly opts: StreamOptions;
  private hls: HlsInstance | null = null;
  private shaka: ShakaPlayerLike | null = null;
  private landing: (() => void) | null = null;
  private resume: (() => void) | null = null;
  private claims = 0;
  private closed = false;

  constructor(opts: StreamOptions) {
    this.opts = opts;
    this.video = opts.video;
  }

  /** Gives the element the master at `url` once the server has named the keyframe it
   * really begins at, which `settled` hears first. Another master, or `close`, calls
   * it off. */
  openMaster(url: string, anchorSec: number, settled: (realSec: number) => void): void {
    const superseded = this.claim();
    void resolveMasterStart(url, anchorSec).then((realSec) => {
      if (superseded()) {
        return;
      }
      settled(realSec);
      this.attach(url);
    });
  }

  /** Seeks to `absSec` once the element knows the length of the file it was given. */
  startAt(absSec: number): void {
    this.landing = seekOnceOnMetadata(this.video, absSec);
  }

  /** Leaves the playhead where the viewer puts it, though the source had yet to land. */
  dropLanding(): void {
    this.landing?.();
    this.landing = null;
  }

  whenPlayable(then: () => void): void {
    this.resume = onceCanPlay(this.video, then);
  }

  /** Whether an MSE library feeds the element: it changes address by itself. */
  followsRoute(): boolean {
    return this.shaka !== null || this.hls !== null;
  }

  recover(): boolean {
    return recoverMse(this.shaka, this.hls);
  }

  release(): void {
    this.hls?.destroy();
    this.hls = null;
    void this.shaka?.destroy();
    this.shaka = null;
    this.video.removeAttribute('src');
    this.dropLanding();
    this.resume?.();
    this.resume = null;
  }

  close(): void {
    this.closed = true;
    this.release();
  }

  private claim(): () => boolean {
    this.claims += 1;
    const claim = this.claims;
    return () => this.closed || claim !== this.claims;
  }

  private attach(url: string): void {
    const superseded = this.claim();
    if (this.playsHlsItself()) {
      this.attachNative(url);
      return;
    }
    attachMseMaster({
      video: this.video,
      url,
      fromSec: 0,
      plan: this.opts.plan,
      addresses: this.opts.addresses,
      shaka: this.opts.shaka,
      stale: superseded,
      onShaka: (player) => {
        this.shaka = player;
      },
      onHls: (hls) => {
        this.hls = hls;
      },
      onGiveUp: this.opts.route.onGiveUp,
      onRefused: this.opts.route.onRefused,
      onNative: () => this.attachNative(url),
    });
  }

  private playsHlsItself(): boolean {
    if (this.opts.forceNativeHls) {
      return true;
    }
    return (
      this.video.canPlayType('application/vnd.apple.mpegurl') !== '' &&
      !joinsHlsNearItsEnd(navigator.userAgent)
    );
  }

  private attachNative(url: string): void {
    // Safari / WKWebView: prefer native HLS, whose stack decodes Dolby
    // (AC3 / E-AC3) in full surround where hls.js + MSE cannot.
    this.dropLanding();
    this.video.src = url;
    this.video.preload = 'auto';
    this.landing = startStreamAt(this.video, 0);
  }
}
