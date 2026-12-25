import { useT } from '@kromatv/ui';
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
  const engines = availableEngines().map((id) => ({
    id,
    label: t(ENGINE_LABEL_KEY[id]),
    note: t(ENGINE_NOTE_KEY[id]),
  }));
  const setEngine = (id: string) => {
    const picked = engines.find((engine) => engine.id === id);
    if (picked) {
      pickEngine(picked.id);
    }
  };
  return { engines, engineId: enginePref, setEngine };
}
