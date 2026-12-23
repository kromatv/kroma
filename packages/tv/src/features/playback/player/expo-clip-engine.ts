import { createVideoPlayer, type VideoPlayer, type VideoPlayerEvents } from 'expo-video';
import type { ClipEngine } from '#tv/features/playback/player/clip-backend';
import type { EngineListeners } from '#tv/shared/playback/engine';

const TIME_UPDATE_SEC = 0.25;

/** A clip on expo-video's platform player (AVPlayer on Apple TV, Media3 on
 * Android TV), opened once from its file and released with the engine. */
export class ExpoClipEngine implements ClipEngine {
  readonly player: VideoPlayer;
  private readonly listeners: EngineListeners;
  private readonly subscriptions: { remove(): void }[];
  private bufferedSec = 0;
  private durationSec = 0;

  constructor(url: string, listeners: EngineListeners) {
    const player = createVideoPlayer({ uri: url });
    player.timeUpdateEventInterval = TIME_UPDATE_SEC;
    this.player = player;
    this.listeners = listeners;
    this.subscriptions = [
      player.addListener('timeUpdate', this.heardTime),
      player.addListener('playingChange', this.heardPlaying),
      player.addListener('statusChange', this.heardStatus),
      player.addListener('videoTrackChange', this.heardTrack),
      player.addListener('playToEnd', () => listeners.onEnded()),
    ];
    listeners.onSurfaceChange?.();
  }

  private readonly heardTime: VideoPlayerEvents['timeUpdate'] = ({
    currentTime,
    bufferedPosition,
  }) => {
    this.bufferedSec = bufferedPosition;
    this.listeners.onTime(currentTime);
    this.listeners.onBuffered(bufferedPosition);
    this.reportDuration();
  };

  private readonly heardPlaying: VideoPlayerEvents['playingChange'] = ({ isPlaying }) => {
    if (isPlaying) {
      this.listeners.onPlay();
    } else {
      this.listeners.onPause();
    }
  };

  private readonly heardStatus: VideoPlayerEvents['statusChange'] = ({ status }) => {
    if (status === 'loading') {
      this.listeners.onWaiting();
    } else if (status === 'error') {
      this.listeners.onError();
    } else if (status === 'readyToPlay') {
      this.reportDuration();
      this.listeners.onPlaying();
      this.listeners.onReady();
    }
  };

  private readonly heardTrack: VideoPlayerEvents['videoTrackChange'] = ({ videoTrack }) => {
    const size = videoTrack?.size;
    if (size && size.height > 0) {
      this.listeners.onAspect?.(size.width / size.height);
    }
  };

  private reportDuration(): void {
    const total = this.player.duration;
    if (!Number.isFinite(total) || total <= 0 || total === this.durationSec) {
      return;
    }
    this.durationSec = total;
    this.listeners.onDuration(total);
  }

  play(): void {
    this.player.play();
  }
  pause(): void {
    this.player.pause();
  }
  isPaused(): boolean {
    return !this.player.playing;
  }
  position(): number {
    return this.player.currentTime;
  }
  duration(): number {
    return this.durationSec;
  }
  bufferedEnd(): number {
    return this.bufferedSec;
  }
  seekTo(sec: number): void {
    this.player.currentTime = sec;
  }
  setRate(rate: number): void {
    this.player.playbackRate = rate;
  }
  destroy(): void {
    for (const subscription of this.subscriptions) {
      subscription.remove();
    }
    try {
      this.player.pause();
      this.player.release();
    } catch {
      return;
    }
  }
}
