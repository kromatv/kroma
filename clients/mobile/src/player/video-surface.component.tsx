import { type VideoPlayer, VideoView } from 'expo-video';
import { type ReactNode, type Ref, useCallback, useImperativeHandle, useState } from 'react';
import { StyleSheet } from 'react-native';
import type { NativeSubtitle } from './native-subtitle';
import { useElsewhere } from './use-external-playback.hook';
import { usePipSubtitles } from './use-pip-subtitles.hook';
import { useVisiblePlayback } from './use-visible-playback.hook';

export interface PlayerVideoHandle {
  startPip: () => void;
}

interface VideoPip {
  inPip: boolean;
  external: boolean;
  elsewhere: boolean;
  startPip: () => void;
}

/** The picture under a phone player's chrome: one `VideoView` with picture in
 * picture and AirPlay, paused when the app leaves the screen without either.
 * `children` draws the chrome over it. */
export function VideoSurface({
  player,
  fill,
  nativeSubtitle = null,
  ref,
  children,
}: Readonly<{
  player: VideoPlayer;
  fill: boolean;
  nativeSubtitle?: NativeSubtitle | null;
  ref?: Ref<PlayerVideoHandle>;
  children(pip: VideoPip): ReactNode;
}>) {
  const [view, setView] = useState<VideoView | null>(null);
  const [inPip, setInPip] = useState(false);
  const { external, elsewhere } = useElsewhere(player, { inPip });
  useVisiblePlayback(player, elsewhere);
  usePipSubtitles(player, elsewhere, nativeSubtitle);
  const startPip = useCallback(() => {
    void view?.startPictureInPicture().catch(() => undefined);
  }, [view]);
  useImperativeHandle(ref, () => ({ startPip }), [startPip]);
  return (
    <>
      <VideoView
        ref={setView}
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit={fill ? 'cover' : 'contain'}
        nativeControls={false}
        allowsPictureInPicture
        startsPictureInPictureAutomatically
        onPictureInPictureStart={() => setInPip(true)}
        onPictureInPictureStop={() => setInPip(false)}
      />
      {children({ inPip, external, elsewhere, startPip })}
    </>
  );
}
