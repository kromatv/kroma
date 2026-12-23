import type {
  PlayingChangeEventPayload,
  StatusChangeEventPayload,
  TimeUpdateEventPayload,
  VideoPlayer,
} from 'expo-video';

interface Subscription {
  remove(): void;
}

export interface PlaybackHandlers {
  status: (event: StatusChangeEventPayload) => void;
  time: (event: TimeUpdateEventPayload) => void;
  playing: (event: PlayingChangeEventPayload) => void;
  end: () => void;
}

/** `handle`, deaf once `live` says the engine is over: the native player goes on
 * reporting after its last source was taken away. */
export function whileLive<Args extends unknown[]>(
  live: () => boolean,
  handle: (...args: Args) => void,
): (...args: Args) => void {
  return (...args) => {
    if (live()) {
      handle(...args);
    }
  };
}

/** Subscribes `on` to how `player` plays, for as long as `live`. */
export function listenToPlayback(
  player: VideoPlayer,
  live: () => boolean,
  on: PlaybackHandlers,
): Subscription[] {
  return [
    player.addListener('statusChange', whileLive(live, on.status)),
    player.addListener('timeUpdate', whileLive(live, on.time)),
    player.addListener('playingChange', whileLive(live, on.playing)),
    player.addListener('playToEnd', whileLive(live, on.end)),
  ];
}

export function removeAll(subscriptions: readonly Subscription[]): void {
  for (const subscription of subscriptions) {
    subscription.remove();
  }
}
