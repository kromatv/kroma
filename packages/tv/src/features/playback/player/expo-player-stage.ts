import type { NowPlaying } from '@kromatv/core';
import type { VideoPlayer, VideoPlayerEvents } from 'expo-video';
import {
  createPlayer,
  releasePlayer,
  retirePlayer,
  setPlayerRate,
  sourceOf,
} from '#tv/features/playback/player/expo-video-player';

/** What an engine hears from the player on its stage. */
export type StageEvents = Pick<
  VideoPlayerEvents,
  'timeUpdate' | 'playingChange' | 'statusChange' | 'playToEnd' | 'availableAudioTracksChange'
>;

/**
 * The one platform player an engine has open, at the rate and the gain the engine
 * was last told. A player that left the stage is no longer heard: a failed source
 * reports its failure seconds late, over the player that replaced it.
 */
export class ExpoPlayerStage {
  private readonly on: StageEvents;
  private readonly panel: NowPlaying | null;
  private player: VideoPlayer | null = null;
  private subscriptions: { remove(): void }[] = [];
  private rate = 1;
  private gain = 1;

  /** `panel` is what the system's own panel says of the title, where it has one. */
  constructor(on: StageEvents, panel: NowPlaying | null) {
    this.on = on;
    this.panel = panel;
  }

  get current(): VideoPlayer | null {
    return this.player;
  }

  /** Retires the player on stage and puts one for `url` in its place. */
  open(url: string): VideoPlayer {
    this.leave(retirePlayer);
    const player = createPlayer(url, this.panel);
    player.volume = this.gain;
    this.player = player;
    this.listenTo(player);
    return player;
  }

  /** Points the player on stage at `url` and hands it to `then`. False where there is
   * none, or where it refuses: a player refusing a new source is one not to keep. */
  takes(url: string, then: (player: VideoPlayer) => void): boolean {
    if (!this.player) {
      return false;
    }
    try {
      this.player.replace(sourceOf(url, this.panel));
      then(this.player);
      return true;
    } catch {
      return false;
    }
  }

  close(): void {
    this.leave(releasePlayer);
  }

  setRate(rate: number): void {
    this.rate = rate;
  }

  applyRate(): void {
    setPlayerRate(this.player, this.rate);
  }

  setGain(gain: number): void {
    this.gain = gain;
    if (this.player) {
      this.player.volume = gain;
    }
  }

  private listenTo(player: VideoPlayer): void {
    const onStage =
      <Said extends unknown[]>(hear: (...said: Said) => void) =>
      (...said: Said): void => {
        if (this.player === player) {
          hear(...said);
        }
      };
    this.subscriptions = [
      player.addListener('timeUpdate', onStage(this.on.timeUpdate)),
      player.addListener('playingChange', onStage(this.on.playingChange)),
      player.addListener('statusChange', onStage(this.on.statusChange)),
      player.addListener('playToEnd', onStage(this.on.playToEnd)),
      player.addListener('availableAudioTracksChange', onStage(this.on.availableAudioTracksChange)),
    ];
  }

  private leave(letGo: (player: VideoPlayer) => void): void {
    for (const subscription of this.subscriptions) {
      subscription.remove();
    }
    this.subscriptions = [];
    const leaving = this.player;
    this.player = null;
    if (leaving) {
      letGo(leaving);
    }
  }
}
