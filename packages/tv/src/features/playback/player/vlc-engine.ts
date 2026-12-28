// Direct only: VLC is for the file the platform's decoder refused, and a remux would spend the
// server's time on a limit VLC does not have. The player is the view, driven by props.

import type { AudioFilterMode } from '@kromatv/ui';
import { BaseTvEngine, type EngineOptions } from '#tv/features/playback/player/base-engine';
import type { TvEngine } from '#tv/shared/playback/engine';
import { releaseVlcPlanes, type VlcPlaneStats } from '#tv/shared/playback/vlc-plane';

const FULL_CACHE_PERCENT = 100;

interface DebugRow {
  label: string;
  value: string;
}

// Only what libVLC answered: a zero would read as no frames dropped.
function counterRows({ lostPictures, displayedPictures, inputBitrate }: VlcPlaneStats): DebugRow[] {
  const rows: DebugRow[] = [];
  if (displayedPictures > 0) {
    const decoded = displayedPictures + lostPictures;
    rows.push({ label: 'Dropped frames', value: `${lostPictures} / ${decoded}` });
  }
  // libVLC reports bytes per microsecond.
  if (inputBitrate > 0) {
    rows.push({ label: 'Bitrate', value: `${(inputBitrate * 8).toFixed(1)} Mb/s` });
  }
  return rows;
}

interface VlcSourceState {
  uri: string;
  startMs: number;
}

export class VlcEngine extends BaseTvEngine implements TvEngine {
  readonly kind = 'vlc' as const;
  private seekMs = 0;
  private seekNonce = 0;
  private rate = 1;
  private gain = 1;
  private bufferPercent = 0;
  private lastState = 'idle';
  private stats: VlcPlaneStats | null = null;
  source: VlcSourceState;

  constructor(opts: EngineOptions) {
    super({ ...opts, direct: true });
    this.source = this.sourceAt(opts.startSec);
    // `engineRef` is a ref: without the nonce the plane never mounts and the screen stays black.
    this.listeners.onSurfaceChange?.();
  }

  private sourceAt(absSec: number): VlcSourceState {
    return { uri: this.sourceUrl(), startMs: Math.max(0, Math.round(absSec * 1000)) };
  }

  override restart(absSec: number): void {
    const next = this.sourceAt(absSec);
    if (next.uri === this.source.uri) {
      this.reanchor(absSec);
      return;
    }
    this.source = next;
    this.listeners.onSurfaceChange?.();
  }

  /** What the surface hands the native view: a seek is a nonce it acts on once. */
  get viewState(): {
    paused: boolean;
    seekMs: number;
    seekNonce: number;
    audioTrack: number;
    audioFilter: AudioFilterMode;
    rate: number;
    gain: number;
  } {
    return {
      paused: this.paused,
      seekMs: this.seekMs,
      seekNonce: this.seekNonce,
      audioTrack: this.rendition,
      audioFilter: this.filter,
      rate: this.rate,
      gain: this.gain,
    };
  }

  setAudioFilter(mode: AudioFilterMode): void {
    this.filter = mode;
  }

  canChangeRate(): boolean {
    return true;
  }

  setRate(rate: number): void {
    this.rate = rate;
  }

  setGain(gain: number): void {
    this.gain = gain;
    this.listeners.onSurfaceChange?.();
  }

  // VLC has its own compressor and gain, so the server never encodes the sound again.
  audioFilterSupported(): boolean {
    return true;
  }

  /** Event plumbing for the surface: VLC reports in milliseconds. */
  reportTime(timeMs: number, lengthMs: number): void {
    if (this.destroyed) {
      return;
    }
    this.elSec = timeMs / 1000;
    this.listeners.onTime(this.position());
    this.listeners.onBuffered(this.bufferedEnd());
    const seconds = lengthMs / 1000;
    if (seconds > 0 && seconds !== this.durSec) {
      this.durSec = seconds;
      this.listeners.onDuration(seconds);
    }
  }

  reportState(state: string, percent = FULL_CACHE_PERCENT): void {
    if (this.destroyed) {
      return;
    }
    if (state === 'buffering') {
      this.bufferingReported(percent);
      return;
    }
    this.lastState = state;
    switch (state) {
      case 'playing':
        this.paused = false;
        this.listeners.onPlaying();
        this.listeners.onReady();
        break;
      case 'paused':
        this.pause();
        break;
      case 'ended':
        this.listeners.onEnded();
        break;
    }
  }

  // VLC says it is buffering while it plays, at 100% too.
  private bufferingReported(percent: number): void {
    this.bufferPercent = percent;
    this.listeners.onBuffered(this.bufferedEnd());
    if (percent < FULL_CACHE_PERCENT) {
      this.lastState = 'buffering';
      this.listeners.onWaiting();
      return;
    }
    this.lastState = this.paused ? 'paused' : 'playing';
    this.listeners.onReady();
    if (!this.paused) {
      this.listeners.onPlaying();
    }
  }

  reportError(): void {
    if (!this.destroyed) {
      this.listeners.onError();
    }
  }

  /** libVLC's own media counters, pushed from the plane on the time tick. */
  reportStats(stats: VlcPlaneStats): void {
    if (this.destroyed) {
      return;
    }
    this.stats = stats;
  }

  debugRows(): DebugRow[] {
    return [
      { label: 'Plane', value: 'libVLC' },
      { label: 'VLC state', value: this.lastState },
      { label: 'VLC buffer', value: `${Math.round(this.bufferPercent)}%` },
      ...(this.stats ? counterRows(this.stats) : []),
    ];
  }

  // These three only move the engine's state: <VlcSurface> hands it to the view as props, the one
  // way that works under Fabric without a view ref.
  play(): void {
    this.nowPlaying();
  }

  pause(): void {
    this.nowPaused();
  }

  seekTo(absSec: number): void {
    this.seekMs = Math.max(0, Math.round(absSec * 1000));
    this.seekNonce += 1;
    // At once, so the bar stays where it was dropped.
    this.elSec = absSec;
    this.listeners.onTime(this.position());
  }

  // libVLC says how full its cache is, which is not a length of film.
  bufferedEnd(): null {
    return null;
  }

  // No master to load again, so every seek is native.
  protected reanchor(absSec: number): void {
    this.seekTo(absSec);
  }

  setAudioRendition(rendition: number): void {
    this.rendition = rendition;
  }

  // React unmounts the plane one commit later, and both decoders would be held at once.
  destroy(): void {
    this.destroyed = true;
    releaseVlcPlanes();
  }
}
