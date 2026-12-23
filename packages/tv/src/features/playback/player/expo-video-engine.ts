// The NATIVE playback backend: expo-video (AVPlayer on Apple TV, Media3/ExoPlayer
// on Android TV). Follows BaseTvEngine's direct/master model, with a one-shot
// direct->master fallback for containers the platform demuxer can't open (e.g.
// MKV on tvOS).
//
// Unlike the other native engines, its <VideoView> sits in the view tree instead
// of rendering to a plane behind the page - hence `kind` is 'video' and `setRect`
// is absent.

import type { MediaItem } from '@kromatv/client/media';
import { audioTracksOf } from '@kromatv/core';
import { nativeFineRate } from '@kromatv/ui/native-player';
import type {
  PlayingChangeEventPayload,
  StatusChangeEventPayload,
  TimeUpdateEventPayload,
  VideoPlayer,
} from 'expo-video';
import { BaseTvEngine, type EngineOptions } from '#tv/features/playback/player/base-engine';
import type { TvEngine } from '#tv/shared/playback/engine';
import { MasterRescue } from '#tv/features/playback/player/engine-rescue';
import { ExpoDirectAudio } from '#tv/features/playback/player/expo-direct-audio';
import { ExpoPlayerStage } from '#tv/features/playback/player/expo-player-stage';
import { playerDebugRows, readPlayerNumber } from '#tv/features/playback/player/expo-video-player';

export class ExpoVideoEngine extends BaseTvEngine implements TvEngine {
  readonly kind = 'video' as const;
  private bufSec: number | null = null;
  private pendingSeek: number | null = null;
  private readonly audio = new ExpoDirectAudio(audioTracksOf(this.item));
  private clockSettled = true;
  private ended = false;
  private readonly stage = new ExpoPlayerStage({
    timeUpdate: (update) => this.timeReported(update),
    playingChange: (change) => this.playingReported(change),
    statusChange: (change) => this.statusReported(change),
    playToEnd: () => this.endReported(),
    availableAudioTracksChange: () => this.tracksReported(),
  });
  private readonly rescue = new MasterRescue({
    refreshSession: () => this.client.refreshSession(),
    restart: () => this.reanchor(this.position()),
    broken: () => this.listeners.onError(),
    gone: () => this.destroyed,
  });

  constructor(opts: EngineOptions) {
    super(opts);
    this.resetClock(opts.startSec);
    this.open(this.sourceUrl());
    this.settleStart();
  }

  /** Null until the first open; replaced on every re-anchor. */
  get videoPlayer(): VideoPlayer | null {
    return this.stage.current;
  }

  private open(url: string): void {
    if (this.destroyed) {
      return;
    }
    const player = this.stage.open(url);
    this.clockSettled = true;
    // Notify the surface before playing: React hasn't re-rendered <VideoView>
    // onto the new player yet.
    this.listeners.onSurfaceChange?.();
    this.goOn(player);
  }

  private goOn(player: VideoPlayer): void {
    if (!this.paused) {
      player.play();
    }
  }

  private timeReported({ currentTime, bufferedPosition }: TimeUpdateEventPayload): void {
    if (!this.clockSettled) {
      return;
    }
    this.elSec = currentTime;
    // The event carries it, so take it from there: reading the property back
    // off a player that is mid-swap throws, and `readPlayerNumber` answers
    // that with a 0 the seek bar draws as "nothing buffered".
    this.bufSec = bufferedPosition ?? this.bufSec;
    this.listeners.onTime(this.position());
    this.lengthReported(readPlayerNumber(() => this.videoPlayer?.duration ?? 0));
    this.listeners.onBuffered(this.bufferedEnd());
  }

  // In master mode the reported duration is the remaining anchored span,
  // so the item's own runtime (durSec) stays authoritative.
  private lengthReported(sec: number): void {
    if (this.mode === 'direct' && sec > 0 && sec !== this.durSec) {
      this.durSec = sec;
      this.listeners.onDuration(sec);
    }
  }

  private playingReported({ isPlaying }: PlayingChangeEventPayload): void {
    this.paused = !isPlaying;
    if (!isPlaying) {
      this.listeners.onPause();
      return;
    }
    this.stage.applyRate();
    this.rescue.playing();
    this.listeners.onPlay();
  }

  private statusReported({ status, error }: StatusChangeEventPayload): void {
    this.clockSettled = true;
    if (status === 'loading') {
      this.listeners.onWaiting();
    }
    if (status === 'readyToPlay' && this.applyPending()) {
      this.listeners.onPlaying();
      this.listeners.onReady();
    }
    if (status === 'error') {
      this.failed(error);
    }
  }

  private endReported(): void {
    this.ended = true;
    this.listeners.onEnded();
  }

  private tracksReported(): void {
    const player = this.videoPlayer;
    if (player && !this.audio.listed(player, this.rendition)) {
      this.playTrackFromServer();
    }
  }

  private failed(error: unknown): void {
    if (this.mode !== 'master' || !this.rescue.failed(error)) {
      this.fail();
    }
  }

  private applyPending(): boolean {
    const player = this.videoPlayer;
    if (!player) {
      return false;
    }
    if (!this.audio.ready(player, this.rendition)) {
      this.playTrackFromServer();
      return false;
    }
    const seek = this.pendingSeek;
    this.pendingSeek = null;
    if (seek != null) {
      player.currentTime = seek;
      this.elSec = seek;
    }
    return true;
  }

  private playTrackFromServer(): void {
    const at = this.pendingSeek ?? this.position();
    this.mode = 'master';
    this.listeners.onWaiting();
    this.reanchor(at);
  }

  // Every path that moves the anchor comes through here, so none can leave the
  // previous source's buffered depth to be drawn against the new one.
  private resetClock(absSec: number): void {
    if (this.mode === 'master') {
      this.baseSec = absSec;
      this.elSec = 0;
    }
    this.pendingSeek = this.mode === 'direct' && absSec > 0 ? absSec : null;
    this.audio.opened(this.mode);
    this.bufSec = null;
    this.clockSettled = false;
  }

  /** In master mode, re-anchors at `absSec` on the server; in direct mode, seeks
   * within the file. */
  protected reanchor(absSec: number): void {
    this.resetClock(absSec);
    this.settleStart();
    // Another source keeps the existing player and <VideoView>; swapping the whole
    // VideoPlayer would black the picture out for the handover.
    if (!this.stage.takes(this.sourceUrl(), (player) => this.goOn(player))) {
      this.open(this.sourceUrl());
    }
  }

  private settleStart(): void {
    this.settlesAnchor(this.sourceUrl(), () => this.listeners.onTime(this.position()));
  }

  play(): void {
    if (this.ended) {
      this.playFromStart();
    } else {
      this.videoPlayer?.play();
    }
    this.paused = false;
  }

  // A film that ran to its end starts again from its beginning, as a video
  // element does. `play` alone leaves this player sitting on its last frame.
  private playFromStart(): void {
    this.ended = false;
    if (this.mode === 'direct') {
      this.videoPlayer?.replay();
    } else {
      this.seekTo(0);
    }
    this.videoPlayer?.play();
  }

  pause(): void {
    this.videoPlayer?.pause();
    this.paused = true;
  }

  canChangeRate(): boolean {
    return nativeFineRate();
  }

  setRate(rate: number): void {
    this.stage.setRate(rate);
    if (!this.paused) {
      this.stage.applyRate();
    }
  }

  setGain(gain: number): void {
    this.stage.setGain(gain);
  }

  debugRows(): { label: string; value: string }[] {
    return playerDebugRows(this.videoPlayer);
  }

  bufferedEnd(): number {
    const buffered = this.bufSec ?? readPlayerNumber(() => this.videoPlayer?.bufferedPosition ?? 0);
    return this.baseSec + Math.max(0, buffered);
  }

  seekTo(absSec: number): void {
    const player = this.videoPlayer;
    if (!player) {
      return;
    }
    this.ended = false;
    // The anchored master is a complete VOD playlist from baseSec, so a target
    // at or after it is a native seek - instant, no re-anchor. Two exceptions
    // still need one: seeking before the anchor, or far enough ahead to outrun
    // the remux.
    if (this.mode === 'master' && !this.reachesInMaster(absSec)) {
      this.reanchor(absSec);
      return;
    }
    this.elSec = absSec - this.baseSec;
    player.currentTime = this.elSec;
    this.listeners.onTime(this.position());
  }

  setAudioRendition(rendition: number): void {
    const changed = rendition !== this.rendition;
    this.rendition = rendition;
    const player = this.videoPlayer;
    if (!player) {
      return;
    }
    // Direct mode exposes the file's own audio tracks: switch in place, no
    // server round trip.
    if (this.mode === 'direct') {
      if (!this.audio.picked(player, rendition)) {
        this.playTrackFromServer();
      }
      return;
    }
    // The master carries one audio rendition, so changing track means a new
    // master at the current position.
    if (changed) {
      this.reanchor(this.position());
    }
  }

  hasMultipleAudioTracks(item: MediaItem): boolean {
    return audioTracksOf(item).length > 1;
  }

  destroy(): void {
    this.destroyed = true;
    this.stage.close();
    this.bufSec = null;
  }
}
