// `direct` lets mpv open the file; `master` is the remux for one it cannot. It draws on a plane
// the shell cuts into the page.

import { AT_FILM_START_SEC, MPV_CAPS } from '@kromatv/core';
import type { AudioFilterMode, PlaneRect } from '@kromatv/ui';
import { BaseTvEngine, type EngineOptions } from '#tv/features/playback/player/base-engine';
import { isAudioTrack, MPV_AF } from '#tv/features/playback/player/mpv-audio';
import { planeMargins } from '#tv/features/playback/player/mpv-plane';
import { playerMasterUrl } from '#tv/features/playback/player/master-url';
import { MpvShell } from '#tv/features/playback/player/mpv-shell';
import { getTauri, isLinuxDesktopShell } from '#tv/shared/playback/engine';

const HELD_BEHIND_SEC = 20;

const whenNumber = (on: (value: number) => void) => (data: unknown) => {
  if (typeof data === 'number') {
    on(data);
  }
};

const whether = (yes: () => void, no: () => void) => (data: unknown) => {
  if (data === true) {
    yes();
  } else {
    no();
  }
};

export class MpvEngine extends BaseTvEngine {
  readonly kind = 'mpv';
  private readonly shell: MpvShell;
  private cacheSec = 0;
  // mpv's own track ids, in file order: not always 1, 2, 3, as fonts and cover art take ids too.
  private audioIds: number[] = [];
  private pendingSeek: number | null = null;
  private readonly properties = new Map<string, (data: unknown) => void>([
    ['time-pos', whenNumber((sec) => this.timeReported(sec))],
    ['duration', whenNumber((sec) => this.lengthReported(sec))],
    ['demuxer-cache-time', whenNumber((sec) => this.cacheReported(sec))],
    [
      'pause',
      whether(
        () => this.nowPaused(),
        () => this.nowPlaying(),
      ),
    ],
    [
      'paused-for-cache',
      whether(
        () => this.listeners.onWaiting(),
        () => this.listeners.onPlaying(),
      ),
    ],
    ['track-list', (data) => this.tracksReported(data)],
  ]);

  constructor(opts: EngineOptions) {
    super(opts);
    const bridge = getTauri();
    if (!bridge) {
      throw new Error('mpv bridge unavailable');
    }
    this.shell = new MpvShell(bridge);
    this.wantsStart(opts.startSec);
  }

  protected override masterUrl(): string {
    return playerMasterUrl(this.opening(), MPV_CAPS);
  }

  start(): void {
    void this.shell.listen({
      property: (name, data) => this.properties.get(name)?.(data),
      loaded: () => this.onLoaded(),
      ended: () => this.listeners.onEnded(),
      broken: () => this.fail(),
      gone: () => this.fatal(),
    });
    this.open();
  }

  // No retry on the master: the mpv process itself is unusable.
  private fatal(): void {
    this.fellBack = true;
    this.listeners.onError();
  }

  private timeReported(sec: number): void {
    this.elSec = sec;
    this.listeners.onTime(this.position());
  }

  /** Direct mode: mpv's duration is the real absolute runtime; prefer it over the
   * catalogue value. Master mode: the remux restarts at 0, so mpv's duration is the
   * REMAINING tail from the anchor - keep the catalogue total. */
  private lengthReported(sec: number): void {
    if (sec > 0 && this.mode === 'direct') {
      this.durSec = sec;
      this.listeners.onDuration(sec);
    }
  }

  private cacheReported(sec: number): void {
    this.cacheSec = sec;
    this.listeners.onBuffered(this.baseSec + sec);
  }

  /** The observed `track-list`: remember mpv's own audio track ids (in file order)
   * so a rendition maps to the right track, then re-assert the wanted one. */
  private tracksReported(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    this.audioIds = data.filter(isAudioTrack).map((t) => t.id);
    // Again, now that the real ids are known.
    if (this.audioIds.length) {
      this.selectAudio(this.rendition);
    }
  }

  private onLoaded(): void {
    if (this.mode === 'direct') {
      this.land();
      this.selectAudio(this.rendition);
    } else {
      this.elSec = 0;
    }
    // Always: the mpv process outlives engines and would keep the last title's filter.
    this.applyFilter();
    this.sourceReady();
  }

  private wantsStart(absSec: number): void {
    const direct = this.mode === 'direct';
    this.pendingSeek = direct && absSec > AT_FILM_START_SEC ? absSec : null;
  }

  private land(): void {
    const target = this.pendingSeek;
    this.pendingSeek = null;
    if (target !== null) {
      this.elSec = target;
      this.shell.command('seek', target, 'absolute');
    }
  }

  private open(): void {
    this.cacheSec = 0;
    this.openSource((url) => {
      this.shell.load(url, this.mode === 'direct' ? this.elSec : 0, () => this.fail());
    });
  }

  protected reanchor(absSec: number): void {
    this.resumeOnLoad = !this.paused;
    this.placeAt(absSec);
    this.wantsStart(absSec);
    this.open();
  }

  // Falls back to R + 1, mpv's usual numbering, until the track list arrives.
  private selectAudio(rendition: number): void {
    const id = this.audioIds[rendition];
    this.shell.set('aid', id ?? rendition + 1);
  }

  play(): void {
    this.shell.set('pause', false);
    this.nowPlaying();
  }
  pause(): void {
    this.shell.set('pause', true);
    this.nowPaused();
  }
  bufferedEnd(): number {
    return this.baseSec + Math.max(this.elSec, this.cacheSec);
  }

  canChangeRate(): boolean {
    return true;
  }

  setRate(rate: number): void {
    this.shell.set('speed', rate);
  }

  setGain(gain: number): void {
    this.shell.setGain(gain);
  }

  debugRows(): { label: string; value: string }[] {
    return [
      { label: 'Plane', value: 'mpv' },
      { label: 'Demuxer cache', value: `${this.cacheSec.toFixed(1)} s` },
    ];
  }

  // The mpv of a Linux computer is its own, and an FFmpeg before 8 reads nothing more of a master
  // sought past what mpv holds of it.
  protected override reachesInMaster(absSec: number): boolean {
    return super.reachesInMaster(absSec) && (!isLinuxDesktopShell() || this.holds(absSec));
  }

  private holds(absSec: number): boolean {
    const isBehind = absSec >= this.position() - HELD_BEHIND_SEC;
    return isBehind && absSec <= this.baseSec + this.cacheSec;
  }

  seekTo(absSec: number): void {
    if (this.mode === 'master' && !this.reachesInMaster(absSec)) {
      this.reanchor(absSec);
      return;
    }
    this.elSec = Math.max(0, absSec - this.baseSec);
    this.shell.command('seek', this.elSec, 'absolute');
  }

  setAudioRendition(rendition: number): void {
    if (rendition === this.rendition) {
      return;
    }
    this.rendition = rendition;
    // The master carries one audio track, so it is opened again.
    if (this.mode === 'direct') {
      this.selectAudio(rendition);
      return;
    }
    this.reanchor(this.position());
  }

  setAudioFilter(mode: AudioFilterMode): void {
    if (mode === this.filter) {
      return;
    }
    this.filter = mode;
    this.applyFilter();
  }

  private applyFilter(): void {
    this.shell.set('af', this.filter === 'off' ? '' : MPV_AF[this.filter]);
  }

  setRect(rect: PlaneRect | null): void {
    if (isLinuxDesktopShell()) {
      return;
    }
    for (const [property, ratio] of planeMargins(rect)) {
      this.shell.set(property, ratio);
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.shell.close();
  }
}
