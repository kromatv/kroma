import { apiErrorText, useAsyncAction, useT } from '@kromatv/module-sdk';
import { useSettledValue } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import type { NamingTemplatesView, NamingView, SampleNames } from './api.gen';
import { useTorrentsApi } from './api.hook';
import { useLatestAnswer } from './use-latest-answer.hook';

const SAMPLE_DELAY_MS = 250;
const SAVED_MS = 2500;

function useSavedFlag(): [boolean, (saved: boolean) => void] {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) {
      return undefined;
    }
    const timer = setTimeout(() => setSaved(false), SAVED_MS);
    return () => clearTimeout(timer);
  }, [saved]);
  return [saved, setSaved];
}

function useSample(templates: NamingTemplatesView, stored: NamingView): SampleNames {
  const torrents = useTorrentsApi();
  const { latest } = useLatestAnswer();
  const [sample, setSample] = useState(stored.sample);
  const settled = useSettledValue(templates, SAMPLE_DELAY_MS);

  useEffect(() => {
    if (settled === stored.templates) {
      return;
    }
    latest(torrents.namingSample(settled))
      .then(setSample)
      .catch(() => undefined);
  }, [torrents, latest, settled, stored.templates]);

  return sample;
}

/** The naming templates being edited, from the `stored` ones: the sample
 *  follows the edits once they settle, and `saved` says for a moment that the
 *  last save went through. */
export function useNamingDraft(stored: NamingView) {
  const t = useT();
  const torrents = useTorrentsApi();
  const { busy, error, run } = useAsyncAction();
  const [templates, setTemplates] = useState(stored.templates);
  const [saved, setSaved] = useSavedFlag();
  const sample = useSample(templates, stored);

  const edit = (key: keyof NamingTemplatesView, value: string) => {
    setTemplates((current) => ({ ...current, [key]: value }));
    setSaved(false);
  };

  const save = () =>
    run(
      async () => {
        await torrents.saveNaming(templates);
        setSaved(true);
      },
      (e) => apiErrorText(e, t('naming.saveFailed')),
    );

  return { templates, sample, edit, save, saving: busy, saved, saveError: error };
}
