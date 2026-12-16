import type { DeclaredPurpose, NetworkView, Rule } from '@kromatv/client/network';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Dialog, Field } from '@kromatv/ui/kit';
import { useState } from 'react';
import { ChoiceSelect } from '#admin/features/network/network-choice-select.component';
import { callerChoices, purposeChoices } from '#admin/shared/network/network-flows';
import { RuleActionField } from '#admin/features/network/network-rule-action';
import { type RuleDraft, ruleFromDraft } from '#admin/shared/network/network-rules';

type RuleCheck = ReturnType<typeof ruleFromDraft>;
type CheckedField = 'host' | 'port' | 'address';
type FieldErrors = Partial<Record<CheckedField, MessageKey>>;

const FIELD_ERROR: Record<CheckedField, MessageKey> = {
  host: 'network.hostInvalid',
  port: 'network.portInvalid',
  address: 'network.addressRangeInvalid',
};

function errorsOf(check: RuleCheck): FieldErrors {
  return check.ok ? {} : { [check.field]: FIELD_ERROR[check.field] };
}

interface RuleDialogProps {
  initial: RuleDraft;
  id: string;
  adding: boolean;
  purposes: readonly DeclaredPurpose[];
  networks: readonly NetworkView[];
  callerName: (caller: string) => string;
  onDone: (rule: Rule) => void;
  onCancel: () => void;
}

export function RuleDialog({
  initial,
  id,
  adding,
  purposes,
  networks,
  callerName,
  onDone,
  onCancel,
}: Readonly<RuleDialogProps>) {
  const t = useT();
  const [draft, setDraft] = useState(initial);
  const [touched, setTouched] = useState(false);
  const result = ruleFromDraft(draft, id);
  const errors = touched ? errorsOf(result) : {};
  const errorText = (key: MessageKey | undefined) => (key ? t(key) : undefined);
  const edit = (patch: Partial<RuleDraft>) => setDraft((previous) => ({ ...previous, ...patch }));

  const confirm = () => {
    setTouched(true);
    if (result.ok) {
      onDone(result.rule);
    }
  };

  return (
    <Dialog.Root
      open
      title={adding ? t('network.ruleAddTitle') : t('network.ruleEditTitle')}
      width="md"
      onClose={onCancel}
    >
      <Field.Root label={t('network.colCaller')}>
        <ChoiceSelect
          block
          label={t('network.colCaller')}
          anyLabel={t('network.anyCaller')}
          value={draft.caller}
          choices={callerChoices(purposes, [], draft.caller)}
          nameOf={callerName}
          onValueChange={(caller) => edit({ caller, purpose: null })}
        />
      </Field.Root>
      <Field.Root label={t('network.colPurpose')}>
        <ChoiceSelect
          block
          label={t('network.colPurpose')}
          anyLabel={t('network.anyPurpose')}
          value={draft.purpose}
          choices={purposeChoices(purposes, [], draft.caller, draft.purpose)}
          onValueChange={(purpose) => edit({ purpose })}
        />
      </Field.Root>
      <Field.Root
        label={t('network.colHost')}
        error={errorText(errors.host)}
        value={draft.host}
        onValueChange={(host) => edit({ host })}
      >
        <Field.Input placeholder={t('network.hostPlaceholder')} onBlur={() => setTouched(true)} />
        <Field.Hint>{t('network.hostHint')}</Field.Hint>
      </Field.Root>
      <Field.Root
        label={t('network.colPort')}
        error={errorText(errors.port)}
        value={draft.port}
        onValueChange={(port) => edit({ port })}
      >
        <Field.Input placeholder={t('network.portPlaceholder')} onBlur={() => setTouched(true)} />
      </Field.Root>
      <Field.Root
        label={t('network.colAddress')}
        error={errorText(errors.address)}
        value={draft.address}
        onValueChange={(address) => edit({ address })}
      >
        <Field.Input
          placeholder={t('network.addressRangePlaceholder')}
          onBlur={() => setTouched(true)}
        />
        <Field.Hint>{t('network.addressRangeHint')}</Field.Hint>
      </Field.Root>
      <RuleActionField
        value={draft.action}
        networks={networks}
        onChange={(action) => edit({ action })}
      />
      <Field.Root
        label={t('network.colNote')}
        value={draft.note}
        onValueChange={(note) => edit({ note })}
      >
        <Field.Input placeholder={t('network.notePlaceholder')} />
      </Field.Root>
      <Dialog.Footer>
        <Dialog.Actions
          onCancel={onCancel}
          cancelLabel={t('common.cancel')}
          onConfirm={confirm}
          confirmLabel={adding ? t('network.ruleAdd') : t('network.ruleApply')}
        />
      </Dialog.Footer>
    </Dialog.Root>
  );
}
