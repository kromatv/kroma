import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { usePlaybackSession } from '#web/features/playback/use-playback-session.hook';
import type { WebController } from '#web/features/playback/controller/use-web-controller.hook';
import type { MovieView } from '#web/shared/lib/connection/api';

function pauseQuietly(v: HTMLVideoElement | null): void {
  try {
    v?.pause();
  } catch {
    // An element on its way out may refuse; the film is over either way.
  }
}

/** Reports the viewing to the server, and answers the words of the administrator
 * who stopped it, or null while nobody has. The film pauses when they do. */
export function useAdminStop(
  item: MovieView,
  { pb, videoRef, playbackMode, audioLabel, subtitleLabel }: Omit<WebController, 'controller'>,
): string | null {
  const t = useT();
  const [stopped, setStopped] = useState<string | null>(null);
  usePlaybackSession({
    item,
    getPosition: pb.getPosition,
    videoRef,
    baseSec: pb.baseSec,
    playing: pb.playing,
    waiting: pb.waiting,
    mode: playbackMode,
    audioLabel,
    subtitleLabel,
    onTerminated: (message) => {
      pauseQuietly(videoRef.current);
      setStopped(message?.trim() || t('player.stoppedDefault'));
    },
  });
  return stopped;
}
