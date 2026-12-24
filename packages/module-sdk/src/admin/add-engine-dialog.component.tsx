import { apiErrorText } from '@kromatv/client';
import { Box, Dialog, Field, SegmentGroup, Text } from '@kromatv/ui/kit';
import { useT } from '../scope';
import { type EngineDraft, useEngineDraft } from './engine-draft.hook';
import type { EngineChoice } from './engines.hook';
import { FieldForm } from './field-form.component';
import { useAsyncAction } from './hooks';

export interface AddEngineOptions {
  engines: EngineChoice[];
  title: string;
  onSubmit: (engineId: string, values: Record<string, string>) => Promise<void>;
}

type PickerProps = Readonly<{ engines: EngineChoice[]; draft: EngineDraft }>;

function EnginePicker({ engines, draft }: PickerProps) {
  const t = useT();
  return (
    <SegmentGroup.Root value={draft.engine?.id ?? ''} onValueChange={draft.pickEngine}>
      {engines.map(({ id, label }) => (
        <SegmentGroup.Item key={id} value={id}>
          <SegmentGroup.Label>{t(label ?? id)}</SegmentGroup.Label>
        </SegmentGroup.Item>
      ))}
    </SegmentGroup.Root>
  );
}

function EngineForm({ draft, error }: Readonly<{ draft: EngineDraft; error: string | null }>) {
  const t = useT();
  return (
    <Box gap={16}>
      <Field.Root label={t('field.name')} value={draft.name} onValueChange={draft.setName}>
        <Field.Input icon="tag" />
      </Field.Root>
      <FieldForm fields={draft.fields} values={draft.values} onChange={draft.setField} />
      {error ? (
        <Text variant="meta" color="danger">
          {error}
        </Text>
      ) : null}
    </Box>
  );
}

type AddEngineDialogProps = Readonly<{
  ask: AddEngineOptions;
  onAdded: () => void;
  onCancel: () => void;
}>;

export function AddEngineDialog({ ask, onAdded, onCancel }: AddEngineDialogProps) {
  const t = useT();
  const { busy, error, run } = useAsyncAction();
  const draft = useEngineDraft(ask.engines);
  const { engine, name, values } = draft;

  const add = async () => {
    if (engine) {
      await ask.onSubmit(engine.id, { name: name.trim(), ...values });
      onAdded();
    }
  };

  return (
    <Dialog.Root open title={ask.title} width="md" onClose={onCancel}>
      {ask.engines.length > 1 ? <EnginePicker engines={ask.engines} draft={draft} /> : null}
      <EngineForm draft={draft} error={error} />
      <Dialog.Actions
        onCancel={onCancel}
        cancelLabel={t('common.cancel')}
        onConfirm={() => run(add, (failure) => apiErrorText(failure, t('requests.actionFailed')))}
        confirmLabel={busy ? t('common.saving') : t('common.save')}
        busy={busy}
        disabled={!draft.complete}
      />
    </Dialog.Root>
  );
}
