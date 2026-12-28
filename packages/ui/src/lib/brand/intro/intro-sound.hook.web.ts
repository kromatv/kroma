import { useEffect, useEffectEvent, useState } from 'react';
import { fadeVolume } from '#ui/services/volume-fade';
import { FADE_MS, type Heard, type IntroSound } from './intro-sound';

const SOUND = new URL('../../../assets/kroma-intro.mp3', import.meta.url).href;

function open(): HTMLAudioElement {
  const audio = new Audio(SOUND);
  audio.preload = 'auto';
  return audio;
}

function listen(audio: HTMLAudioElement, isHeard: Heard): () => void {
  const onPlaying = () =>
    isHeard(audio.currentTime, (seconds) => {
      audio.currentTime = seconds;
    });
  audio.addEventListener('playing', onPlaying);
  return () => {
    audio.removeEventListener('playing', onPlaying);
    audio.pause();
  };
}

/** An old engine's `play()` returns nothing. */
function play(audio: HTMLAudioElement, refused: () => void): void {
  const asked: Promise<void> | undefined = audio.play();
  asked?.catch((error: unknown) => {
    if (error instanceof DOMException && error.name === 'NotAllowedError') {
      refused();
    }
  });
}

function fade(audio: HTMLAudioElement): void {
  const level = (volume: number) => {
    audio.volume = volume;
  };
  fadeVolume({ from: audio.volume, to: 0, ms: FADE_MS }, level, () => audio.pause());
}

/** The sound of the intro. */
export function useIntroSound(heard: Heard): IntroSound {
  const [audio] = useState(open);
  const [isRefused, setIsRefused] = useState(false);
  const isHeard = useEffectEvent<Heard>((seconds, seek) => {
    setIsRefused(false);
    heard(seconds, seek);
  });

  useEffect(() => listen(audio, isHeard), [audio]);

  return {
    play: () => play(audio, () => setIsRefused(true)),
    fade: () => fade(audio),
    isRefused,
  };
}
