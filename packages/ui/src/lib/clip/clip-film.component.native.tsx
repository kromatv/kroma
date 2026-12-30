import { useVideoPlayer, type VideoPlayer, type VideoSource, VideoView } from 'expo-video';
import { useEffect, useEffectEvent } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useEasedValue } from '#ui/lib/motion/eased-value.hook';
import { nativeBufferBudget } from '#ui/lib/player/native-player';
import type { ClipFilmProps } from './clip-film.types';
import { useVoiceFade } from './voice-fade.hook';

function keepToItself(player: VideoPlayer): void {
  player.audioMixingMode = 'mixWithOthers';
  player.allowsExternalPlayback = false;
  player.showNowPlayingNotification = false;
  player.keepScreenOnWhilePlaying = false;
  player.volume = 0;
  const budget = nativeBufferBudget();
  if (budget) {
    player.bufferOptions = budget;
  }
}

function quietly(call: () => void): void {
  try {
    call();
  } catch {
    return;
  }
}

function hear(player: VideoPlayer, { sound }: Pick<ClipFilmProps, 'sound'>): void {
  player.muted = !sound;
}

function setLevel(player: VideoPlayer, level: number): void {
  player.volume = level;
}

const sourceOf = ({ src, streamed }: Pick<ClipFilmProps, 'src' | 'streamed'>): VideoSource =>
  streamed ? { uri: src, contentType: 'hls' } : { uri: src, useCaching: true };

function usePlayed(props: Readonly<ClipFilmProps>): VideoPlayer {
  const { playing, sound } = props;
  const player = useVideoPlayer(sourceOf(props), keepToItself);
  useEffect(() => {
    quietly(() => hear(player, { sound }));
  }, [player, sound]);
  useEffect(() => {
    if (!playing) {
      return undefined;
    }
    quietly(() => player.play());
    return () => quietly(() => player.pause());
  }, [player, playing]);
  return player;
}

function useToldWhenOver(player: VideoPlayer, onOver: () => void): void {
  const over = useEffectEvent(onOver);
  useEffect(() => {
    const heard = [
      player.addListener('playToEnd', () => over()),
      player.addListener('statusChange', ({ status }) => {
        if (status === 'error') {
          over();
        }
      }),
    ];
    return () => heard.forEach((each) => each.remove());
  }, [player]);
}

/** A film that covers its parent, on the platform's own player. It leaves alone
 * what is playing elsewhere, on this device or on a television. */
export function ClipFilm(props: Readonly<ClipFilmProps>) {
  const player = usePlayed(props);
  const opacity = useEasedValue(Number(props.shown), props.fadeMs);
  useToldWhenOver(player, props.onOver);
  useVoiceFade((level) => quietly(() => setLevel(player, level)), props);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents="none">
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        surfaceType="textureView"
        useExoShutter={false}
        nativeControls={false}
        onFirstFrameRender={props.onPicture}
      />
      {props.children}
    </Animated.View>
  );
}
