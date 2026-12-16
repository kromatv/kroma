import { apiErrorText } from '@kromatv/client';
import type { DeclaredPurpose, Rule, RulesUpdate, RulesView } from '@kromatv/client/network';
import { useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { useConfirm } from '@kromatv/ui/kit';
import { useState } from 'react';
import {
  RULE_PRESETS,
  type RulePreset,
  presetRules,
} from '#admin/features/network/network-presets';
import { sameRules } from '#admin/shared/network/network-rules';

/** The rules page's list while the admin edits it, and what they can do to it. */
export interface RulesDraft {
  current: RulesUpdate;
  dirty: boolean;
  saved: boolean;
  busy: boolean;
  error: string | null;
  change: (next: RulesUpdate) => void;
  setRules: (rules: readonly Rule[]) => void;
  discard: () => void;
  save: () => Promise<void>;
  pickPreset: (preset: RulePreset) => Promise<void>;
  remove: (index: number) => Promise<void>;
}

interface Questioned {
  current: RulesUpdate;
  purposes: readonly DeclaredPurpose[];
  change: (next: RulesUpdate) => void;
}

function usePresetPick({ current, purposes, change }: Questioned) {
  const t = useT();
  const confirm = useConfirm();
  return async (preset: RulePreset) => {
    const entry = RULE_PRESETS.find((one) => one.preset === preset);
    if (!entry) {
      return;
    }
    const ok =
      current.rules.length === 0 ||
      (await confirm({
        title: t('network.presetConfirmTitle', { preset: t(entry.labelKey) }),
        message: t('network.presetConfirmMessage', { hint: t(entry.hintKey) }),
        confirmLabel: t('network.presetConfirm'),
        cancelLabel: t('common.cancel'),
      }));
    if (ok) {
      change(presetRules(preset, purposes));
    }
  };
}

function useRuleRemoval({ current, change }: Omit<Questioned, 'purposes'>) {
  const t = useT();
  const confirm = useConfirm();
  return async (index: number) => {
    const ok = await confirm({
      title: t('network.ruleRemoveTitle', { position: index + 1 }),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (ok) {
      change({ ...current, rules: current.rules.filter((_, at) => at !== index) });
    }
  };
}

function useRulesSave(current: RulesUpdate, reload: () => Promise<void>, done: () => void) {
  const t = useT();
  const { client } = useAdminHost();
  const { busy, error, run } = useAsyncAction();
  const save = () =>
    run(
      async () => {
        await client.network.saveRules(current);
        await reload();
        done();
      },
      (cause) => apiErrorText(cause, t('network.saveFailed')),
    );
  return { busy, error, save };
}

/** The stored rules in `view` as a draft the admin edits: unsaved until `save`
 *  sends it and `reload` brings the stored list back. */
export function useRulesDraft(view: RulesView, reload: () => Promise<void>): RulesDraft {
  const [draft, setDraft] = useState<RulesUpdate | null>(null);
  const [saved, setSaved] = useState(false);
  const stored: RulesUpdate = { defaultAction: view.defaultAction, rules: view.rules };
  const current = draft ?? stored;
  const change = (next: RulesUpdate) => {
    setSaved(false);
    setDraft(next);
  };
  const saving = useRulesSave(current, reload, () => {
    setDraft(null);
    setSaved(true);
  });
  const pickPreset = usePresetPick({ current, purposes: view.purposes, change });
  const remove = useRuleRemoval({ current, change });

  return {
    current,
    dirty: draft !== null && !sameRules(draft, stored),
    saved,
    change,
    setRules: (rules) => change({ ...current, rules: [...rules] }),
    discard: () => setDraft(null),
    ...saving,
    pickPreset,
    remove,
  };
}
