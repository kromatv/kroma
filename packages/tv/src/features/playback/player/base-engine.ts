// Shared base for the native video-plane backends (Samsung AVPlay, Android
// ExoPlayer, desktop mpv): a `direct` mode on the original file's absolute
// timeline, and a `master` mode on the server's HLS remux anchored at `baseSec`
// (its clock restarts at 0, so the absolute position is `baseSec + elSec`).

import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import {
  AT_FILM_START_SEC,
  decodableAudioCodecs,
  decodableVideoCodecs,
  decoderMaxFrame,
  type PlaybackCapabilities,
  resolveMasterStart,
  STALL_NUDGE_SEC,
} from '@kromatv/core';
import type { AudioFilterMode } from '@kromatv/ui';
import type { EngineListeners, TvEngine } from '#tv/shared/playback/engine';

export interface EngineOptions {
  client: KromaClient;
  capabilities?: PlaybackCapabilities;
  item: MediaItem;
  durationSec: number;
  initialRendition: number;
  startSec: number;
  direct: boolean;
  audioFilter?: AudioFilterMode;
  listeners: EngineListeners;
}

/** Seconds: a master-mode seek further ahead than this re-anchors, since it is
 * past the anchored remux's production edge. Direct mode always seeks natively. */
export const NATIVE_SEEK_AHEAD = 60;

/**
 * The filter the SERVER can apply, which is not every mode the app offers:
 * `boost` is plain gain and belongs to whichever engine is decoding, so asking
 * the server for it would spend a re-encode on a filter it does not have.
 */
export function serverAudioFilter(mode: AudioFilterMode): 'standard' | 'night' | undefined {
  return mode === 'standard' || mode === 'night' ? mode : undefined;
}

export abstract class BaseTvEngine implements TvEngine {
  abstract readonly kind: TvEngine['kind'];
  protected readonly client: KromaClient;
  protected readonly capabilities: PlaybackCapabilities | undefined;
  protected readonly item: MediaItem;
  protected readonly listeners: EngineListeners;
  protected mode: 'direct' | 'master';
  protected fellBack = false;
  protected durSec: number;
  protected baseSec = 0;
  protected elSec = 0;
  protected paused = false;
  protected destroyed = false;
  protected rendition: number;
  protected filter: AudioFilterMode;
  protected filterMaster = false;
  protected resumeOnLoad = false;
  private anchorings = 0;

  protected constructor(opts: EngineOptions) {
    this.client = opts.client;
    this.capabilities = opts.capabilities;
    this.item = opts.item;
    this.listeners = opts.listeners;
    this.durSec = opts.durationSec;
    this.rendition = opts.initialRendition;
    this.filter = opts.audioFilter ?? 'off';
    this.mode = opts.direct ? 'direct' : 'master';
    this.placeAt(opts.startSec);
  }

  /** Puts the clock at `absSec`: on the file's own timeline, or as the anchor of
   * a master whose clock restarts at 0. */
  protected placeAt(absSec: number): void {
    const direct = this.mode === 'direct';
    this.baseSec = direct ? 0 : absSec;
    this.elSec = direct ? absSec : 0;
  }

  protected sourceUrl(): string {
    return this.mode === 'direct'
      ? this.client.media.streamUrl(this.item.id)
      : this.client.media.hlsMasterUrl(this.item.id, false, this.baseSec, this.rendition, {
          // Declared on every master, not just the fallback one: the server copies
          // audio unless it is told what this device decodes, so a master that says
          // nothing is served a codec it may only be able to play as silence.
          copyCodecs: this.declaredAudioCodecs(),
          videoCodecs: this.declaredVideoCodecs(),
          maxFrame: decoderMaxFrame(this.item, this.capabilities),
        });
  }

  protected declaredVideoCodecs(): string[] {
    return decodableVideoCodecs(this.capabilities);
  }

  protected declaredAudioCodecs(): string[] {
    return decodableAudioCodecs(this.capabilities);
  }

  /** Moves the anchor of a master opened at `url` to the keyframe its remux really
   * began at, then calls `settled`, unless the engine opened another source or went
   * away meanwhile. False when the anchor is already the real start: a file, or a
   * master at the top of the film. */
  protected settlesAnchor(url: string, settled: () => void): boolean {
    this.anchorings += 1;
    const anchoring = this.anchorings;
    if (this.mode !== 'master' || this.baseSec <= AT_FILM_START_SEC) {
      return false;
    }
    void resolveMasterStart(url, this.baseSec).then((realSec) => {
      if (this.destroyed || anchoring !== this.anchorings) {
        return;
      }
      this.baseSec = realSec;
      settled();
    });
    return true;
  }

  /** Hands `open` the current source: an anchored master once its real start is
   * known, anything else at once. */
  protected openSource(open: (url: string) => void): void {
    const url = this.sourceUrl();
    if (!this.settlesAnchor(url, () => open(url))) {
      open(url);
    }
  }

  /** Whether the running master can be sought to `absSec` without a new anchor. */
  protected reachesInMaster(absSec: number): boolean {
    return absSec >= this.baseSec && absSec <= this.position() + NATIVE_SEEK_AHEAD;
  }

  /** The source is open: the caller starts the film the first time, and a source
   * opened again starts by itself if the film was playing. */
  protected sourceReady(): void {
    this.listeners.onDuration(this.durSec);
    this.listeners.onReady();
    if (this.resumeOnLoad) {
      this.resumeOnLoad = false;
      this.play();
    }
  }

  protected nowPlaying(): void {
    this.paused = false;
    this.listeners.onPlay();
  }

  protected nowPaused(): void {
    this.paused = true;
    this.listeners.onPause();
  }

  protected fail(): void {
    if (this.destroyed) {
      return;
    }
    const pos = this.position();
    if (!this.fallsBack()) {
      this.listeners.onError();
      return;
    }
    this.listeners.onWaiting();
    this.reanchor(pos);
  }

  private fallsBack(): boolean {
    const direct = this.mode === 'direct';
    if (this.fellBack || !(direct || this.filterMaster)) {
      return false;
    }
    this.fellBack = true;
    this.mode = direct ? 'master' : 'direct';
    if (!direct) {
      this.dropFilter();
    }
    return true;
  }

  // A remux the server can't produce must cost the filter, not the title.
  private dropFilter(): void {
    this.filterMaster = false;
    this.filter = 'off';
    this.listeners.onAudioFilterUnavailable?.();
  }

  position(): number {
    return this.baseSec + this.elSec;
  }
  duration(): number {
    return this.durSec;
  }
  isPaused(): boolean {
    return this.paused;
  }
  nudge(): void {
    this.seekTo(this.position() + STALL_NUDGE_SEC);
  }
  restart(absSec: number): void {
    this.reanchor(absSec);
  }

  protected abstract reanchor(absSec: number): void;

  abstract canChangeRate(): boolean;
  abstract play(): void;
  abstract pause(): void;
  abstract bufferedEnd(): number | null;
  abstract seekTo(absSec: number): void;
  abstract setAudioRendition(rendition: number): void;
  abstract destroy(): void;
}
