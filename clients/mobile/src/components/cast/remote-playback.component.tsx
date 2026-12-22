import type { CastNowPlaying } from '@kromatv/client/cast';
import { useCast } from '@kromatv/ui';
import { styles, useStyles } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { ScrollView } from 'react-native';
import { goBack } from '#mobile/lib/nav';
import { spacing } from '#mobile/lib/theme';
import { RemoteActions } from './remote-actions.component';
import { RemoteArtwork } from './remote-artwork.component';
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
  const letGo = () => {
    void send({ type: 'stop' });
    select(null);
  };
  return {
    stop: () => {
      letGo();
      goBack(router);
    },
    continueHere: () => {
      const at = Math.round(position() / 1000);
      letGo();
      router.replace(`/player/${playing.item.id}?start=${at}`);
    },
  };
}

/** What the television plays, and every order the phone can give about it. */
export function RemotePlayback({ playing, ...actions }: Readonly<RemotePlaybackProps>) {
  const s = useStyles(sDefinition);
  const { send } = useCast();
  const { stop, continueHere } = useHandOver(playing);

  return (
    <ScrollView contentContainerStyle={s.body}>
      <RemoteArtwork item={playing.item} />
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
      <RemoteActions
        {...actions}
        playing={playing}
        onNext={() => void send({ type: 'skipNext' })}
        onContinueHere={continueHere}
        onStop={stop}
      />
    </ScrollView>
  );
}

const sDefinition = styles({
  body: { gap: spacing.md, pb: spacing.xl },
});
