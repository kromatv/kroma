// Native Samsung AVPlay backend, in one of two source modes: `direct` opens
// the original file URL and lets the TV demux/decode it natively; `master` is
// the server's HLS remux for files AVPlay can't demux, anchored at `baseSec` so
// a resume/far seek over a network mount starts fast.
//
// AVPlay renders to a video plane behind the page: the player shows a
// transparent `<object type="application/avplayer">` with the HTML chrome
// and subtitle overlay on top.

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
      // The filter runs server-side, so a filtered start opens the remux (at the
      // same position) instead of the original file.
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
      // NB: silencing subtitles here (IDLE state) is ignored by Tizen; it's
      // (re)applied in onPrepared (READY) and play (PLAYING) instead.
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
      // A master's duration is the remux's, which on a playlist still being
      // written is the seconds produced so far, not the runtime.
      const runtime = this.direct.runtime();
      if (runtime > 0) {
        this.durSec = runtime;
      }
      // Resume / fallback hand-off: land on the target before frames roll.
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
    // Direct sources restore at the ABSOLUTE position; anchored masters at the
    // relative one (their clock restarts at the anchor).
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
  // AVPlay reports no buffered range, and handing back the position would draw
  // a zero-length buffer as though it had been measured.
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
    // onPrepared fires onReady; the hook restarts playback there.
  }

  setRect(rect: PlaneRect | null): void {
    this.plane.resize(rect);
  }

  setAudioRendition(rendition: number): void {
    const changed = rendition !== this.rendition;
    this.rendition = rendition;
    // Direct: in-place native track switch. Master: the stream carries only
    // one audio track, so a language switch reopens it at the current position.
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
