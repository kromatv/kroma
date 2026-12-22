import type { PlaybackState } from '@kromatv/client/playback';

/** What a player tells a server or a remote about itself. A film that ran out
 *  of data is `buffering` even while its own flag still says it plays. */
export function reportedState(player: { waiting: boolean; playing: boolean }): PlaybackState {
  if (player.waiting) {
    return 'buffering';
  }
  return player.playing ? 'playing' : 'paused';
}
