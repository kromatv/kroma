import { useT } from '@kromatv/ui';
import { useCallback, useMemo } from 'react';
import type { Playback } from '#tv/features/playback/player/use-direct-playback.hook';
import {
  availableEngines,
  ENGINE_LABEL_KEY,
  ENGINE_NOTE_KEY,
} from '#tv/shared/settings/engine-pref';

/** The engines this build was compiled with, each with a line saying what it
 * does, and the one the viewer picked. */
export function useEngineChoice({
  enginePref,
  setEngine: pickEngine,
}: Pick<Playback, 'enginePref' | 'setEngine'>) {
  const t = useT();
  const engines = useMemo(
    () =>
      availableEngines().map((id) => ({
        id,
        label: t(ENGINE_LABEL_KEY[id]),
        note: t(ENGINE_NOTE_KEY[id]),
      })),
    [t],
  );
  const setEngine = useCallback(
    (id: string) => {
      const picked = engines.find((engine) => engine.id === id);
      if (picked) {
        pickEngine(picked.id);
      }
    },
    [engines, pickEngine],
  );
  return { engines, engineId: enginePref, setEngine };
}
