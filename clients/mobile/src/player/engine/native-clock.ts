import type { VideoPlayer } from 'expo-video';

/** Further than this between two updates, the clock was moved, not played. */
export const SEEK_JUMP_SEC = 2;
const END_SLACK_SEC = 5;

/** A source that reached this second has really played. */
export const STARTED_AFTER_SEC = 0.5;

/** Whether the clock went from `from` to `to` by playing, not by a seek. */
export function playedOn(player: VideoPlayer, from: number, to: number): boolean {
  const advanced = to - from;
  return player.playing && advanced > 0 && advanced < SEEK_JUMP_SEC;
}

/** Whether the clock is near the end. ExoPlayer reports ENDED for the empty
 * initial source and on every source swap, so its event alone proves nothing. */
export function isAtEnd(player: VideoPlayer): boolean {
  return !(player.duration > 0 && player.currentTime < player.duration - END_SLACK_SEC);
}

export function togglePlay(player: VideoPlayer): void {
  if (player.playing) {
    player.pause();
  } else {
    player.play();
  }
}
