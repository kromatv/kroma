import type { CastNowPlaying } from '@kromatv/client/cast';
import { useCast } from '@kromatv/ui';
import { useRouter } from 'expo-router';
import { goBack } from '#mobile/lib/nav';
import { playerHere } from './player-here';
import { RemoteActions } from './remote-actions.component';
import { RemoteArtwork } from './remote-artwork.component';
import { RemoteBody } from './remote-room.component';
import { RemoteScrub } from './remote-scrub.component';
import { RemoteTransport } from './remote-transport.component';

interface RemotePlaybackProps {
  playing: CastNowPlaying;
  deviceName: string;
  onAudio(): void;
  onSubtitles(): void;
}

function useHandOver(playing: CastNowPlaying) {
  const router = useRouter();
  const { position, send, select } = useCast();
  return {
    stop: () => {
      void send({ type: 'stop' });
      select(null);
      goBack(router);
    },
    continueHere: () => {
      const here = playerHere(playing, position());
      if (!playing.roomId) {
        void send({ type: 'stop' });
      }
      select(null);
      router.replace(here);
    },
  };
}

/** What the television plays, and every order the phone can give about it. */
export function RemotePlayback({ playing, ...actions }: Readonly<RemotePlaybackProps>) {
  const { send } = useCast();
  const { stop, continueHere } = useHandOver(playing);
  const { item } = playing;

  return (
    <RemoteBody
      title={item.metadata?.title ?? item.title}
      picture={<RemoteArtwork item={item} />}
      controls={<RemoteControls playing={playing} />}
    >
      <RemoteActions
        {...actions}
        playing={playing}
        onNext={() => void send({ type: 'skipNext' })}
        onContinueHere={continueHere}
        onStop={stop}
      />
    </RemoteBody>
  );
}

function RemoteControls({ playing }: Readonly<Pick<RemotePlaybackProps, 'playing'>>) {
  const { send } = useCast();
  return (
    <>
      <RemoteScrub
        durationMs={playing.durationMs ?? 0}
        bufferedMs={playing.bufferedMs ?? 0}
        onSeek={(positionMs) => void send({ type: 'seek', positionMs })}
      />
      <RemoteTransport
        state={playing.state}
        onSkip={(deltaMs) => void send({ type: 'skip', deltaMs })}
        onTogglePlay={() => void send({ type: 'togglePlay' })}
      />
    </>
  );
}
