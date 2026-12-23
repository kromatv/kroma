import { useCallback, useState } from 'react';
import type { StageFlash } from '#ui/components/organisms/player/parts/stage-flash';
import { useOneTimer } from './use-one-timer.hook';

const LINGER_MS = 700;

export interface VolumeFlash {
  flash: StageFlash | null;
  /** Show `level` over the picture, and keep showing it while keys keep coming. */
  show(level: number): void;
}

/** The volume echo a keyboard or remote step leaves on the stage. */
export function useVolumeFlash(): VolumeFlash {
  const [flash, setFlash] = useState<StageFlash | null>(null);
  const { start } = useOneTimer();
  const show = useCallback(
    (level: number) => {
      setFlash({ kind: 'volume', level });
      start(() => setFlash(null), LINGER_MS);
    },
    [start],
  );
  return { flash, show };
}
