import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { probeBody } from '#admin/features/ai/ai-config';
import {
  type Busy,
  PROVIDER_BASE,
  type Probe,
  type ProviderForm,
} from '#admin/features/ai/ai-provider-spec';

function useProbe() {
  const t = useT();
  const [busy, setBusy] = useState<Busy>('idle');
  const [probe, setProbe] = useState<Probe>(null);
  const run = (step: Busy, work: () => Promise<void>) => {
    setBusy(step);
    void work()
      .catch(() => setProbe({ ok: false, text: t('admin.aiStatusError') }))
      .finally(() => setBusy('idle'));
  };
  return { busy, probe, setProbe, run };
}

/** What a provider's card does beyond holding its fields: changing them,
 *  which forgets the last test, picking a kind, which points the base URL at
 *  that kind's endpoint, listing the provider's models and testing it. */
export function useProviderTools(
  form: ProviderForm,
  onChange: (patch: Partial<ProviderForm>) => void,
) {
  const { llm } = useAdminHost().client;
  const [models, setModels] = useState<readonly string[]>([]);
  const { busy, probe, setProbe, run } = useProbe();
  const set = (patch: Partial<ProviderForm>) => {
    onChange(patch);
    setProbe(null);
  };
  const loadModels = () =>
    run('models', async () => {
      const listed = await llm.models(probeBody(form));
      setModels(listed.models);
      if (listed.error) {
        setProbe({ ok: false, text: listed.error });
      }
    });
  const test = () =>
    run('test', async () => {
      const answer = await llm.test(probeBody(form));
      setProbe({ ok: answer.ok, text: answer.message });
    });
  const setKind = (kind: string) => {
    set({ provider: kind, baseUrl: PROVIDER_BASE[kind] ?? '' });
    setModels([]);
  };
  return { models, busy, probe, set, setKind, loadModels, test };
}

/** A provider card's tools, as `useProviderTools` gives them. */
export type ProviderTools = ReturnType<typeof useProviderTools>;

/** What every field of a provider's card is given: the provider as the form
 *  holds it, and the card's tools. */
export interface ProviderFieldsProps {
  form: ProviderForm;
  tools: ProviderTools;
}
