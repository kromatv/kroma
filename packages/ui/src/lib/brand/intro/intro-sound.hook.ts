import { useVideoPlayer, type VideoPlayer } from 'expo-video';
import { useEffect, useEffectEvent } from 'react';
import { fadeVolume } from '#ui/services/volume-fade';
import { FADE_MS, type Heard, type IntroSound, type IntroSoundOptions } from './intro-sound';

const SOUND: number = require('../../../assets/kroma-intro.mp3');

function quietly(run: () => void): void {
  try {
    run();
  } catch {}
}

function setUp(player: VideoPlayer): void {
  player.loop = false;
  player.audioMixingMode = 'mixWithOthers';
}

function seek(player: VideoPlayer, seconds: number): void {
  quietly(() => {
    player.currentTime = seconds;
  });
}

function fade(player: VideoPlayer): void {
  const level = (volume: number) =>
    quietly(() => {
      player.volume = volume;
    });
  fadeVolume({ from: 1, to: 0, ms: FADE_MS }, level, () => quietly(() => player.pause()));
}

/** The sound of the intro. A silent one reads no file, and is never heard. */
export function useIntroSound(heard: Heard, { isSilent }: IntroSoundOptions): IntroSound {
  const player = useVideoPlayer(isSilent ? null : SOUND, setUp);
  const isHeard = useEffectEvent(heard);

  useEffect(() => {
    const listener = player.addListener('playingChange', ({ isPlaying }) => {
      if (isPlaying) {
        isHeard(player.currentTime, (seconds) => seek(player, seconds));
      }
    });
    return () => listener.remove();
  }, [player]);

  return {
    play: () => quietly(() => player.play()),
    fade: () => fade(player),
    isRefused: false,
  };
}
