// `direct` opens the original file; `master` is the server's HLS remux from `baseSec`. AVPlay
// draws on a plane behind the page.

import {
  audioTracksOf,
  AVPLAY_HLS_CAPS,
  decodableAudioCodecs,
  decodableVideoCodecs,
} from '@kromatv/core';
import type { AudioFilterMode, PlaneRect } from '@kromatv/ui';
import {
  bestEffort,
  currentSec,
  releasePlayer,
  silenceSubtitles,
} from '#tv/features/playback/player/avplay-calls';
import { AvplayDirectSource } from '#tv/features/playback/player/avplay-direct';
import { AvplayLanding, seekToAnchor } from '#tv/features/playback/player/avplay-landing';
import { AvplayPlane } from '#tv/features/playback/player/avplay-plane';
import { AvplaySeeks } from '#tv/features/playback/player/avplay-seeks';
import {
  BaseTvEngine,
  type EngineOptions,
  serverAudioFilter,
} from '#tv/features/playback/player/base-engine';
import { type AvplayApi, getAvplay } from '#tv/shared/playback/engine';

export class AvplayEngine extends BaseTvEngine {
  readonly kind = 'avplay';
  private readonly api: AvplayApi;
  private readonly plane: AvplayPlane;
  private readonly direct: AvplayDirectSource;
  private readonly landing = new AvplayLanding();
  private readonly seeks: AvplaySeeks;
  private readonly onVisibility: () => void;

  constructor(opts: EngineOptions) {
    super(opts);
    const api = getAvplay();
    if (!api) {
      throw new Error('AVPlay unavailable');
    }
    this.api = api;
    this.plane = new AvplayPlane(api);
    this.direct = new AvplayDirectSource(api, audioTracksOf(opts.item));
    this.seeks = new AvplaySeeks(api, {
      landed: () => this.seekLanded(),
      missed: (sec) => this.reanchor(this.baseSec + sec),
    });
    if (this.filter !== 'off' && this.mode === 'direct') {
      // The filter runs on the server, so a filtered start opens the remux.
      this.filterMaster = true;
      this.mode = 'master';
      this.placeAt(opts.startSec);
    }
    if (this.mode === 'direct') {
      this.direct.wantsStart(opts.startSec);
    }
    this.onVisibility = () => this.handleVisibility();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibility);
    }
    this.open();
  }

  /** A filtered master carries the loudness filter in its mode segment: AVPlay
   * has no client-side audio DSP, so the server's remux applies it instead. */
  protected sourceUrl(): string {
    if (this.mode === 'master' && this.filter !== 'off') {
      return this.client.media.hlsMasterUrl(this.item.id, false, this.baseSec, this.rendition, {
        filter: serverAudioFilter(this.filter),
        copyCodecs: this.declaredAudioCodecs(),
        videoCodecs: this.declaredVideoCodecs(),
      });
    }
    return super.sourceUrl();
  }

  protected override declaredAudioCodecs(): string[] {
    return decodableAudioCodecs(AVPLAY_HLS_CAPS);
  }

  protected override declaredVideoCodecs(): string[] {
    return decodableVideoCodecs(AVPLAY_HLS_CAPS);
  }

  /** Reloads the source at the current position with the new filter mode; a
   * filtered direct source moves onto the remux, and vice versa when turned off. */
  setAudioFilter(mode: AudioFilterMode): void {
    if (mode === this.filter) {
      return;
    }
    this.filter = mode;
    if (this.mode === 'direct') {
      this.filterMaster = true;
      this.mode = 'master';
    } else if (mode === 'off' && this.filterMaster && !this.fellBack) {
      this.filterMaster = false;
      this.mode = 'direct';
    }
    this.listeners.onWaiting();
    this.reanchor(this.position());
  }

  private open(): void {
    this.openSource((url) => this.openNow(url));
  }

  private openNow(url: string): void {
    try {
      this.api.open(url);
      this.plane.show();
      bestEffort(() =>
        this.api.setStreamingProperty('ADAPTIVE_INFO', 'STARTBITRATE=HIGHEST|SKIPBITRATE=LOWEST'),
      );
      // Tizen ignores silencing subtitles while idle; it is done once ready and again on play.
      this.api.setListener({
        onbufferingstart: () => this.listeners.onWaiting(),
        onbufferingcomplete: () => this.listeners.onPlaying(),
        oncurrentplaytime: (ms: number) => this.timeReported(ms),
        onstreamcompleted: () => this.listeners.onEnded(),
        onerror: () => this.fail(),
      });
      this.api.prepareAsync(
        () => this.onPrepared(),
        () => this.fail(),
      );
    } catch {
      this.fail();
    }
  }

  private timeReported(ms: number): void {
    if (!this.seeks.reported(ms / 1000)) {
      return;
    }
    this.elSec = ms / 1000;
    if (this.landing.reported(ms)) {
      this.seekToTop();
    }
    this.direct.applyPendingAudio();
    this.listeners.onTime(this.baseSec + this.elSec);
  }

  private onPrepared(): void {
    if (this.destroyed) {
      return;
    }
    silenceSubtitles(this.api);
    if (this.mode === 'direct') {
      // A master still being written has the duration of what exists so far.
      const runtime = this.direct.runtime();
      if (runtime > 0) {
        this.durSec = runtime;
      }
      // Lands on the target before a frame shows.
      const target = this.direct.land();
      if (target !== null) {
        this.elSec = target;
      }
      this.direct.wantsAudio(this.rendition);
    } else {
      this.elSec = currentSec(this.api);
      this.landing.attached();
    }
    this.sourceReady();
  }

  private seekToTop(): void {
    this.elSec = 0;
    seekToAnchor(this.api, this.landing);
  }

  private handleVisibility(): void {
    if (this.destroyed) {
      return;
    }
    if (document.visibilityState === 'hidden') {
      bestEffort(() => this.api.suspend());
      return;
    }
    // A direct source restores the absolute position, a master the one since its anchor.
    const ms = Math.round((this.mode === 'direct' ? this.position() : this.elSec) * 1000);
    bestEffort(() => this.api.restore(this.sourceUrl(), ms, this.paused ? 'PAUSED' : 'PLAYING'));
  }

  play(): void {
    try {
      this.api.play();
      silenceSubtitles(this.api); // some firmwares only honor it once PLAYING
      this.nowPlaying();
    } catch {
      /* ignore */
    }
  }
  pause(): void {
    try {
      this.api.pause();
      this.nowPaused();
    } catch {
      /* ignore */
    }
  }
  // AVPlay reports no buffered range, and the position would draw an empty buffer as if it were
  // measured.
  bufferedEnd(): null {
    return null;
  }

  debugRows(): { label: string; value: string }[] {
    return [
      { label: 'Plane', value: 'AVPlay' },
      { label: 'Display rect', value: this.plane.describe() },
    ];
  }

  canChangeRate(): boolean {
    return false;
  }

  seekTo(absSec: number): void {
    if (this.mode === 'master' && !this.reachesInMaster(absSec)) {
      this.reanchor(absSec);
      return;
    }
    this.elSec = Math.max(0, absSec - this.baseSec);
    this.seeks.seek(this.elSec);
  }

  private seekLanded(): void {
    if (!this.destroyed) {
      this.listeners.onTime(this.position());
    }
  }

  /** Reopen the current mode's source at `absSec` (master: a new anchor; direct:
   * a post-prepare seek used by the direct→master fallback hand-off too). */
  protected reanchor(absSec: number): void {
    this.seeks.reset();
    this.resumeOnLoad = !this.paused;
    this.placeAt(absSec);
    if (this.mode === 'direct') {
      this.direct.wantsStart(absSec);
    }
    releasePlayer(this.api);
    this.open();
    // onPrepared fires onReady, where the hook starts playback again.
  }

  setRect(rect: PlaneRect | null): void {
    this.plane.resize(rect);
  }

  setAudioRendition(rendition: number): void {
    const changed = rendition !== this.rendition;
    this.rendition = rendition;
    // A master carries one audio track, so another language opens it again.
    const landed = this.mode === 'direct' && this.direct.picksAudio(rendition);
    if (changed && !landed) {
      this.reanchor(this.position());
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.seeks.reset();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibility);
    }
    releasePlayer(this.api);
  }
}
