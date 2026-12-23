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

function useCycle<V>(options: readonly V[], keys: readonly string[], first = keys[0]): Cycle<V> {
  const [picked, setPicked] = useState(first);
  const placeOf = (key?: string) =>
    Math.max(
      0,
      keys.findIndex((one) => one === key),
    );

  return {
    value: options[placeOf(picked)],
    step: (step) => setPicked((from) => keys[(placeOf(from) + step + keys.length) % keys.length]),
  };
}

function modeOf(caps: PlayerSubCapabilities | null, picked?: GenerationMode): GenerationMode {
  if (picked && caps?.[picked]) {
    return picked;
  }
  return caps?.transcribe ? 'transcribe' : 'translate';
}

function useMode(caps: PlayerSubCapabilities | null) {
  const [picked, setPicked] = useState<GenerationMode>();

  const turnMode = () => {
    setPicked((from) => (modeOf(caps, from) === 'transcribe' ? 'translate' : 'transcribe'));
  };

  return { mode: modeOf(caps, picked), setMode: setPicked, turnMode };
}

const LANG_CODES = GEN_LANGS.map((lang) => lang.code);

// A generated track is renumbered when another one goes; its own id is not.
const trackKey = ({ subId, index }: PlayerSub) => subId ?? String(index);

/** What the generation form holds: a mode, the fields of each, and the request
 * they add up to, `null` while there is nothing to translate. */
export function useGenerationForm(
  caps: PlayerSubCapabilities | null,
  sources: readonly PlayerSub[],
) {
  const { mode, setMode, turnMode } = useMode(caps);
  const lang = useCycle(GEN_LANGS, LANG_CODES);
  const quality = useCycle(GEN_QUALITIES, GEN_QUALITIES, 'balanced');
  const source = useCycle(sources, sources.map(trackKey));

  const request = (): SubtitleGenRequest | null => {
    if (mode === 'transcribe') {
      return { mode, lang: lang.value?.code, quality: quality.value };
    }
    return source.value ? { mode, sourceIndex: source.value.index } : null;
  };

  return { mode, setMode, turnMode, lang, quality, source, request };
}

export type GenerationForm = ReturnType<typeof useGenerationForm>;
