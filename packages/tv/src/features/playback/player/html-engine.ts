// The remux starts at 0 from `baseSec`; a seek outside the buffer loads it again from the new
// place.

import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import {
  AT_FILM_START_SEC,
  attachDirectPlay,
  itemBufferPlan,
  type PlaybackCapabilities,
  reachableBufferEnd,
  restartBudget,
  STALL_NUDGE_SEC,
  streamAddresses,
} from '@kromatv/core';
import type { EngineListeners, TvEngine } from '#tv/shared/playback/engine';
import { engineRescue } from '#tv/features/playback/player/engine-rescue';
import { bindMediaEvents } from '#tv/features/playback/player/html-events';
import { htmlChangesRate } from '#tv/features/playback/player/html-rate';
import { HtmlStream } from '#tv/features/playback/player/html-stream';
import { pageMasterUrl } from '#tv/features/playback/player/master-url';

export interface HtmlOptions {
  video: HTMLVideoElement;
  client: KromaClient;
  item: MediaItem;
  capabilities?: PlaybackCapabilities;
  direct: boolean;
  /** Request the AAC renditions of the master (MSE can't decode AC3). */
  masterAac: boolean;
  /** Drive the MSE master through Shaka Player rather than hls.js, the default
   * everywhere Shaka ships, like the web client; `false` is the `remux`
   * preference's explicit hls.js. Native HLS (Safari/WKWebView, legacy webOS)
   * still wins over both. */
  masterShaka: boolean;
  /** Bypass MSE/hls.js: legacy webOS engines (Chromium < 99) cannot decode HEVC
   * through MSE, but the TV's media pipeline plays HLS natively. */
  forceNativeHls?: boolean;
  initialRendition: number;
  durationSec: number;
  startSec: number;
  listeners: EngineListeners;
}

export class HtmlEngine implements TvEngine {
  readonly kind = 'video';
  private readonly v: HTMLVideoElement;
  private readonly opts: HtmlOptions;
  private readonly durSec: number;
  private readonly stream: HtmlStream;
  private direct: boolean;
  private baseSec = 0;
  private rendition: number;
  private destroyed = false;
  private readonly restarts = restartBudget();
  private readonly rescue = engineRescue(this.restarts, {
    refreshSession: () => this.opts.client.refreshSession(),
    restart: () => this.reanchor(this.position()),
    broken: () => this.opts.listeners.onError(),
    gone: () => this.destroyed,
  });
  private readonly cleanupEvents: () => void;

  constructor(opts: HtmlOptions) {
    this.opts = opts;
    this.v = opts.video;
    this.durSec = opts.durationSec;
    this.stream = new HtmlStream({
      video: opts.video,
      // From this title's bitrate: a flat number of seconds can ask for gigabytes, and the browser
      // then drops the film.
      plan: itemBufferPlan(opts.item),
      addresses: streamAddresses(opts.client.route),
      shaka: opts.masterShaka,
      forceNativeHls: opts.forceNativeHls === true,
      route: this.rescue,
    });
    this.direct = opts.direct;
    this.rendition = opts.initialRendition;
    this.cleanupEvents = this.bindEvents();

    this.attach(opts.startSec);
  }

  private attach(absSec: number): void {
    if (!this.direct) {
      this.baseSec = absSec;
      this.attachMaster();
      return;
    }
    attachDirectPlay(this.v, this.opts.client, this.opts.item, { autoplay: false });
    if (absSec > AT_FILM_START_SEC) {
      this.stream.startAt(absSec);
    }
  }

  private bindEvents(): () => void {
    const { listeners, durationSec } = this.opts;
    const onPlaying = () => {
      this.restarts.refill();
      listeners.onPlaying();
    };
    const onError = () => this.refused();
    const heard = { ...listeners, onPlaying, onError };
    return bindMediaEvents(this.v, heard, durationSec, () => this.baseSec);
  }

  private refused(): void {
    if (!this.direct || this.opts.item.video?.codec !== 'av1') {
      this.opts.listeners.onError();
      return;
    }
    const at = this.v.currentTime || this.opts.startSec;
    this.direct = false;
    this.opts.listeners.onWaiting();
    this.reanchor(at);
  }

  private attachMaster(): void {
    // Without the anchor in the URL the server starts at 0 and the picture ignores every seek.
    const { baseSec: startSec, rendition } = this;
    const { client, item, capabilities, masterAac: isAac } = this.opts;
    const url = pageMasterUrl({ client, item, startSec, rendition, capabilities, isAac });
    // The stream starts at the keyframe before the anchor: X-Hls-Start keeps the clock and the
    // subtitles from drifting.
    this.stream.openMaster(url, this.baseSec, (realSec) => {
      this.baseSec = realSec;
    });
  }

  private reanchor(absSec: number): void {
    const wasPlaying = !this.v.paused;
    this.stream.release();
    this.attach(absSec);
    if (wasPlaying) {
      this.stream.whenPlayable(() => this.play());
    }
  }

  play(): void {
    const p = this.v.play() as Promise<void> | undefined;
    p?.catch(() => undefined);
  }
  pause(): void {
    this.v.pause();
  }
  isPaused(): boolean {
    return this.v.paused;
  }
  position(): number {
    return this.baseSec + this.v.currentTime;
  }
  duration(): number {
    if (this.durSec > 0) {
      return this.durSec;
    }
    return Number.isFinite(this.v.duration) ? this.v.duration : 0;
  }
  bufferedEnd(): number {
    const end = reachableBufferEnd(this.v.buffered, this.v.currentTime);
    return end > 0 ? this.baseSec + end : 0;
  }

  nudge(): void {
    this.v.currentTime += STALL_NUDGE_SEC;
  }

  recoverStall(): boolean {
    return this.stream.recover();
  }

  followsRoute(): boolean {
    return this.stream.followsRoute();
  }

  restart(absSec: number): void {
    this.reanchor(absSec);
  }

  seekTo(absSec: number): void {
    if (this.direct) {
      this.v.currentTime = absSec; // direct-play timeline is absolute
      return;
    }
    this.stream.dropLanding();
    const rel = absSec - this.baseSec;
    if (this.stream.reaches(rel)) {
      this.v.currentTime = rel;
      return;
    }
    this.reanchor(absSec);
  }

  canChangeRate(): boolean {
    return htmlChangesRate();
  }

  setRate(rate: number): void {
    if (this.canChangeRate()) {
      this.v.defaultPlaybackRate = rate;
      this.v.playbackRate = rate;
    }
  }

  setGain(gain: number): void {
    this.v.volume = gain;
  }

  setAudioRendition(rendition: number): void {
    if (rendition === this.rendition || this.direct) {
      return;
    }
    this.rendition = rendition;
    // The audio track is muxed in, so another language loads the master again.
    this.reanchor(this.position());
  }

  destroy(): void {
    this.destroyed = true;
    this.cleanupEvents();
    this.stream.close();
    this.v.defaultPlaybackRate = 1;
    this.v.volume = 1;
    this.v.load();
  }
}
