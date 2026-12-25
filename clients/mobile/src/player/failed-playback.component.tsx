import { useEffect, useEffectEvent } from 'react';
import { useT } from '#mobile/lib/i18n';
import { useRecheckServer, useServerReachable } from '#mobile/lib/offline/offline';
import { OfflineScreen } from './offline-screen.component';
import { type PlaybackFailure, playbackFailureCopy } from './playback-failure';
import { PlayerStatusScreen } from './player-status-screen.component';

interface FailedPlaybackProps {
  failure?: PlaybackFailure | null;
  streamed: boolean;
  onBack(): void;
  onRetry(): void;
}

/** The player once it gave up on a title: that its server is out of reach, for
 *  a stream stopped by that, or else why. The server of a stream is asked again
 *  as soon as it stops. A download needs none. */
export function FailedPlayback({
  failure,
  streamed,
  onBack,
  onRetry,
}: Readonly<FailedPlaybackProps>) {
  const t = useT();
  const reachable = useServerReachable();
  const recheck = useEffectEvent(useRecheckServer());
  useEffect(() => {
    if (streamed) {
      recheck();
    }
  }, [streamed]);

  if (streamed && (failure?.kind === 'network' || !reachable)) {
    return <OfflineScreen onBack={onBack} onRetry={onRetry} />;
  }
  return (
    <PlayerStatusScreen
      {...playbackFailureCopy(failure, t)}
      detail={failure?.detail}
      onBack={onBack}
      onRetry={onRetry}
    />
  );
}
