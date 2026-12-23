import { useVideoPlayer, type VideoPlayer } from 'expo-video';

/** An empty native player that goes on in the background and shows on the lock
 * screen. */
export function useNativePlayer(): VideoPlayer {
  return useVideoPlayer(null, (player) => {
    player.timeUpdateEventInterval = 0.5;
    player.staysActiveInBackground = true;
    player.showNowPlayingNotification = true;
  });
}
