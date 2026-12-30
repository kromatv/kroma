// Falls back once from direct to the master, for a container the platform cannot open (MKV on
// tvOS). Its view is in the tree, so `kind` is 'video' and there is no `setRect`.

import type { MediaItem } from '@kromatv/client/media';
import { audioTracksOf, nowPlayingOf } from '@kromatv/core';
import { nativeFineRate, nativeNowPlayingPanel } from '@kromatv/ui/native-player';
import type {
  PlayingChangeEventPayload,
  StatusChangeEventPayload,
  TimeUpdateEventPayload,
  VideoPlayer,
} from 'expo-video';
import type { EngineOptions } from '#tv/features/playback/player/base-engine';
import { nativeMasterUrl } from '#tv/features/playback/player/native-master-url';
import { ServedFilterEngine } from '#tv/features/playback/player/served-filter-engine';
import type { TvEngine } from '#tv/shared/playback/engine';
import { MasterRescue } from '#tv/features/playback/player/engine-rescue';
import { ExpoDirectAudio } from '#tv/features/playback/player/expo-direct-audio';
import { ExpoPlayerStage } from '#tv/features/playback/player/expo-player-stage';
import { playerDebugRows, readPlayerNumber } from '#tv/features/playback/player/expo-video-player';

const STILL_AT_START_SEC = 1;

export class ExpoVideoEngine extends ServedFilterEngine implements TvEngine {
  readonly kind = 'video' as const;
  private bufSec: number | null = null;
  private pendingSeek: number | null = null;
  private readonly audio = new ExpoDirectAudio(audioTracksOf(this.item));
  private clockSettled = true;
  private ended = false;
  private readonly stage = new ExpoPlayerStage(
    {
      timeUpdate: (update) => this.timeReported(update),
      playingChange: (change) => this.playingReported(change),
      statusChange: (change) => this.statusReported(change),
      playToEnd: () => this.endReported(),
      availableAudioTracksChange: () => this.tracksReported(),
    },
    nativeNowPlayingPanel() ? nowPlayingOf(this.client, this.item) : null,
  );
  private readonly rescue = new MasterRescue({
    refreshSession: () => this.client.refreshSession(),
    restart: () => this.reanchor(this.position()),
    broken: () => this.fail(),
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

  protected override masterUrl(): string {
    return nativeMasterUrl(this.opening());
  }

  private open(url: string): void {
    if (this.destroyed) {
      return;
    }
    const player = this.stage.open(url);
    this.clockSettled = true;
    // Before playing: React has not drawn the view for the new player yet.
    this.listeners.onSurfaceChange?.();
    this.goOn(player);
  }

  private goOn(player: VideoPlayer): void {
    if (this.pendingSeek != null) {
      player.currentTime = this.pendingSeek;
    }
    if (!this.paused) {
      player.play();
    }
  }

  private timeReported({ currentTime, bufferedPosition }: TimeUpdateEventPayload): void {
    if (!this.clockSettled) {
      return;
    }
    this.elSec = currentTime;
    // From the event: read off a player in mid-swap, the property throws and would show as an
    // empty buffer.
    this.bufSec = bufferedPosition ?? this.bufSec;
    this.listeners.onTime(this.position());
    this.lengthReported(readPlayerNumber(() => this.videoPlayer?.duration ?? 0));
    this.listeners.onBuffered(this.bufferedEnd());
  }

  // A master's duration is what is left from its anchor, so the title's own runtime counts.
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
    const player = this.videoPlayer;
    if (status === 'readyToPlay' && player && this.applyPending(player)) {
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

  private applyPending(player: VideoPlayer): boolean {
    if (!this.audio.ready(player, this.rendition)) {
      this.playTrackFromServer();
      return false;
    }
    const seek = this.pendingSeek;
    this.pendingSeek = null;
    if (seek != null) {
      this.seekIfDropped(player, seek);
      this.elSec = seek;
    }
    return true;
  }

  private seekIfDropped(player: VideoPlayer, sec: number): void {
    if (readPlayerNumber(() => player.currentTime) < STILL_AT_START_SEC) {
      player.currentTime = sec;
    }
  }

  private playTrackFromServer(): void {
    const at = this.pendingSeek ?? this.position();
    this.mode = 'master';
    this.listeners.onWaiting();
    this.reanchor(at);
  }

  // Every move of the anchor comes through here, so no old buffer is drawn against the new source.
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
    // Another source keeps the player and its view, as a new one blacks the picture.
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

  // `play` alone leaves this player on its last frame.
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
    // The master is whole from its anchor on, so a later target is a native seek, unless it
    // outruns the remux.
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
    // A direct file has its own audio tracks: switched in place.
    if (this.mode === 'direct') {
      if (!this.audio.picked(player, rendition)) {
        this.playTrackFromServer();
      }
      return;
    }
    // The master has one audio track, so another one is another master.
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
