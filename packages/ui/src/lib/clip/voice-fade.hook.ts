import { useEffect, useEffectEvent, useRef } from 'react';
import { fadeVolume } from '#ui/services/volume-fade';
import type { ClipFilmProps } from './clip-film.types';

/** Takes the sound of a film away as its picture goes. */
export function useVoiceFade(
  setLevel: (level: number) => void,
  { shown, fadeMs }: Pick<ClipFilmProps, 'shown' | 'fadeMs'>,
): void {
  const stop = useRef(() => {});
  const set = useEffectEvent(setLevel);
  useEffect(() => {
    if (!shown) {
      return undefined;
    }
    stop.current();
    set(1);
    return () => {
      stop.current = fadeVolume({ from: 1, to: 0, ms: fadeMs }, (level) => set(level));
    };
  }, [shown, fadeMs]);
}
