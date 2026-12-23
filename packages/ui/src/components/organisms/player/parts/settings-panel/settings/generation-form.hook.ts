import { GEN_LANGS, GEN_QUALITIES } from '@kromatv/client/subtitles';
import { useState } from 'react';
import type { PlayerSubCapabilities } from '#ui/components/organisms/player/media-types';
import type { PlayerSub } from '#ui/components/organisms/player/types';
import type { SubtitleGenRequest } from './gen';
import type { Step } from './step-keys';

export type GenerationMode = SubtitleGenRequest['mode'];

/** One value of a list, stepped round it either way. */
export interface Cycle<V> {
  value: V | undefined;
  step: (step: Step) => void;
}

function useCycle<V>(options: readonly V[], first = 0): Cycle<V> {
  const [at, setAt] = useState(first);

  return {
    value: options[at],
    step: (step) => setAt((from) => (from + step + options.length) % options.length),
  };
}

function useMode(caps: PlayerSubCapabilities | null) {
  const [mode, setMode] = useState<GenerationMode>(caps?.transcribe ? 'transcribe' : 'translate');

  const turnMode = () => {
    if (caps?.transcribe && caps.translate) {
      setMode((from) => (from === 'transcribe' ? 'translate' : 'transcribe'));
    }
  };

  return { mode, setMode, turnMode };
}

/** What the generation form holds: a mode, the fields of each, and the request
 * they add up to, `null` while there is nothing to translate. */
export function useGenerationForm(
  caps: PlayerSubCapabilities | null,
  sources: readonly PlayerSub[],
) {
  const { mode, setMode, turnMode } = useMode(caps);
  const lang = useCycle(GEN_LANGS);
  const quality = useCycle(GEN_QUALITIES, GEN_QUALITIES.indexOf('balanced'));
  const source = useCycle(sources);

  const request = (): SubtitleGenRequest | null => {
    if (mode === 'transcribe') {
      return { mode, lang: lang.value?.code, quality: quality.value };
    }
    return source.value ? { mode, sourceIndex: source.value.index } : null;
  };

  return { mode, setMode, turnMode, lang, quality, source, request };
}

export type GenerationForm = ReturnType<typeof useGenerationForm>;
