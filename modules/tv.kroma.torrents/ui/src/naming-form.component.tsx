import { useT } from '@kromatv/module-sdk';
import { Box, Button, Field, Row, Select, Surface, Text } from '@kromatv/ui/kit';
import type { NamingView } from './api.gen';
import { NAMING_CASES, NAMING_FIELDS, type NamingFieldKey } from './naming-fields';
import { NamingSample } from './naming-sample.component';
import { NamingTokenModal } from './naming-tokens.component';
import { useNamingDraft } from './use-naming-draft.hook';

const MONO = { fontFamily: 'monospace', fontSize: 13 } as const;

export function NamingForm({ stored }: Readonly<{ stored: NamingView }>) {
  const t = useT();
  const { templates, sample, edit, save, saving, saved, saveError } = useNamingDraft(stored);
  return (
    <Surface elevated border="border" pad="none" p={24} mt={24}>
      <Box gap={16}>
        {NAMING_FIELDS.map(({ key, labelKey }) => (
          <PatternField
            key={key}
            fieldKey={key}
            label={t(labelKey)}
            value={templates[key]}
            onValueChange={(pattern) => edit(key, pattern)}
          />
        ))}
        <CasePicker value={templates.case} onValueChange={(next) => edit('case', next)} />
      </Box>
      <NamingSample sample={sample} />
      <SaveRow saving={saving} saved={saved} error={saveError} onSave={() => void save()} />
    </Surface>
  );
}

interface SaveRowProps {
  saving: boolean;
  saved: boolean;
  error: string | null;
  onSave: () => void;
}

function SaveRow({ saving, saved, error, onSave }: Readonly<SaveRowProps>) {
  const t = useT();
  return (
    <Row gap={12} mt={20}>
      <Button
        variant="primary"
        size="sm"
        label={t('common.save')}
        onPress={onSave}
        loading={saving}
      />
      {saved ? <Outcome tone="success" text={t('common.saved')} /> : null}
      {error ? <Outcome tone="danger" text={error} /> : null}
    </Row>
  );
}

function Outcome({ tone, text }: Readonly<{ tone: 'success' | 'danger'; text: string }>) {
  return (
    <Text variant="meta" color={tone}>
      {text}
    </Text>
  );
}

interface PatternFieldProps {
  fieldKey: NamingFieldKey;
  label: string;
  value: string;
  onValueChange: (pattern: string) => void;
}

function PatternField({ fieldKey, label, value, onValueChange }: Readonly<PatternFieldProps>) {
  const t = useT();
  const openTokens = () =>
    void NamingTokenModal.call({ fieldKey, fieldLabel: label, value, onChange: onValueChange });
  return (
    <Field.Root label={label} value={value} onValueChange={onValueChange}>
      <Field.Input textStyle={MONO} />
      <Field.Actions>
        <Button
          variant="ghost"
          size="sm"
          icon="braces"
          label={t('naming.tokens')}
          onPress={openTokens}
        />
      </Field.Actions>
    </Field.Root>
  );
}

function CasePicker({
  value,
  onValueChange,
}: Readonly<{ value: string; onValueChange: (next: string) => void }>) {
  const t = useT();
  const label = t('naming.caseLabel');
  return (
    <Box maxW={320}>
      <Field.Root label={label}>
        <Select.Root label={label} value={value} onValueChange={onValueChange}>
          <Select.Trigger block />
          {NAMING_CASES.map((one) => (
            <Select.Item key={one.value} value={one.value}>
              {t(one.labelKey)}
            </Select.Item>
          ))}
        </Select.Root>
      </Field.Root>
    </Box>
  );
}
