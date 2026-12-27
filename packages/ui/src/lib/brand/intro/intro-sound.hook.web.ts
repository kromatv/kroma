import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { fadeVolume } from '#ui/services/volume-fade';
import { FADE_MS, type Heard, type IntroSound } from './intro-sound';

const SOUND = new URL('../../../assets/kroma-intro.mp3', import.meta.url).href;

function open(isHeard: Heard): HTMLAudioElement {
  const audio = new Audio(SOUND);
  audio.preload = 'auto';
  audio.addEventListener('playing', () =>
    isHeard(audio.currentTime, (seconds) => {
      audio.currentTime = seconds;
    }),
  );
  return audio;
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
  const sound = useRef<HTMLAudioElement>(null);
  const [isRefused, setIsRefused] = useState(false);
  const isHeard = useEffectEvent<Heard>((seconds, seek) => {
    setIsRefused(false);
    heard(seconds, seek);
  });

  useEffect(() => {
    const audio = open(isHeard);
    sound.current = audio;
    return () => audio.pause();
  }, []);

  const withSound = (run: (audio: HTMLAudioElement) => void) => {
    if (sound.current) {
      run(sound.current);
    }
  };
  return {
    play: () => withSound((audio) => play(audio, () => setIsRefused(true))),
    fade: () => withSound(fade),
    isRefused,
  };
}
