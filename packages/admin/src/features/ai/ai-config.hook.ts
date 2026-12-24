import type { KromaClient } from '@kromatv/client';
import type { LlmAdminConfig } from '@kromatv/client/llm';
import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { useEffect, useRef, useState } from 'react';
import {
  type AiConfig,
  emptyProvider,
  saveBody,
  toConfig,
  withoutProvider,
  withPatch,
  withProvider,
} from '#admin/features/ai/ai-config';
import type { ProviderForm } from '#admin/features/ai/ai-provider-spec';

function useLoadedConfig({ client, load }: Readonly<{ client: KromaClient; load: boolean }>) {
  const [config, setConfig] = useState<AiConfig | null>(null);
  useEffect(() => {
    let active = true;
    const keep = (loaded: LlmAdminConfig) => {
      if (active) {
        setConfig(toConfig(loaded));
      }
    };
    if (load) {
      client.llm
        .config()
        .then(keep)
        .catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, [client, load]);
  return { config, setConfig };
}

function useProviderEdits(change: (next: (config: AiConfig) => AiConfig) => void) {
  const seq = useRef(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const add = () => {
    const row = emptyProvider(`draft-${seq.current++}`);
    change((config) => withProvider(config, row));
    setExpanded(row.key);
  };
  return {
    expanded,
    add,
    toggle: (key: string) => setExpanded((open) => (open === key ? null : key)),
    remove: (key: string) => change((config) => withoutProvider(config, key)),
    patch: (key: string, patch: Partial<ProviderForm>) =>
      change((config) => withPatch(config, key, patch)),
    makeDefault: (key: string) => change((config) => ({ ...config, defaultKey: key })),
    setEnabled: (enabled: boolean) => change((config) => ({ ...config, enabled })),
  };
}

function useSave(client: KromaClient, adopt: (config: AiConfig) => void) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (config: AiConfig) => {
    setBusy(true);
    setError(null);
    try {
      await client.llm.save(saveBody(config));
      adopt(toConfig(await client.llm.config()));
    } catch {
      setError(t('jobs.saveFailed'));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, save };
}

/** The AI settings as the page edits them, from the server's until saved:
 *  the providers, which one is open and which is the default, and the save,
 *  which takes the server's answer back so new providers get their ids.
 *  Nothing is asked of the server until `load`. */
export function useAiDraft({ load }: Readonly<{ load: boolean }>) {
  const { client } = useAdminHost();
  const { config, setConfig } = useLoadedConfig({ client, load });
  const [stands, setStands] = useState<'loaded' | 'changed' | 'saved'>('loaded');
  const edits = useProviderEdits((next) => {
    setConfig((was) => (was ? next(was) : was));
    setStands('changed');
  });
  const { busy, error, save } = useSave(client, (fresh) => {
    setConfig(fresh);
    setStands('saved');
  });
  const [changed, saved] = [stands === 'changed', stands === 'saved'];
  return { config, changed, saved, busy, error, save, ...edits };
}

/** The AI settings page's state, as `useAiDraft` keeps it. */
export type AiDraft = ReturnType<typeof useAiDraft>;
