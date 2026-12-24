import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, Disclosure, Field, NumberField, Row, Switch, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { ProviderForm, Spec } from '#admin/features/ai/ai-provider-spec';
import type { ProviderFieldsProps } from '#admin/features/ai/ai-provider-tools.hook';

function ReasoningRow({ form, tools, hint }: Readonly<ProviderFieldsProps & { hint: string }>) {
  const t = useT();
  return (
    <Row between gap={16}>
      <Box shrink={1} minW={0}>
        <Text variant="label">{t('admin.aiReasoning')}</Text>
        <Text variant="meta" color="textDim" mt={2}>
          {hint}
        </Text>
      </Box>
      <Switch
        checked={form.reasoning}
        onCheckedChange={(reasoning) => tools.set({ reasoning })}
        label={t('admin.aiReasoning')}
      />
    </Row>
  );
}

interface NumberSetting {
  label: MessageKey;
  hint: MessageKey;
  step: number;
  min: number;
  max?: number;
  shown: (spec: Spec) => boolean;
  read: (form: ProviderForm) => number;
  patch: (value: number) => Partial<ProviderForm>;
}

const NUMBERS: readonly NumberSetting[] = [
  {
    label: 'admin.aiTemperature',
    hint: 'admin.aiTemperatureHint',
    step: 0.1,
    min: 0,
    max: 2,
    shown: (spec) => spec.temperature,
    read: (form) => form.temperature,
    patch: (temperature) => ({ temperature }),
  },
  {
    label: 'admin.aiMaxTokens',
    hint: 'admin.aiMaxTokensHint',
    step: 100,
    min: 64,
    shown: () => true,
    read: (form) => form.maxTokens,
    patch: (maxTokens) => ({ maxTokens }),
  },
];

function NumberRow({
  form,
  tools,
  setting,
}: Readonly<ProviderFieldsProps & { setting: NumberSetting }>) {
  const t = useT();
  const { label, hint, step, min, max } = setting;
  return (
    <Field.Root label={t(label)}>
      <NumberField
        label={t(label)}
        value={setting.read(form)}
        step={step}
        min={min}
        max={max}
        onValueChange={(value) => tools.set(setting.patch(value))}
      />
      <Field.Hint>{t(hint)}</Field.Hint>
    </Field.Root>
  );
}

/** The fold under a provider's fields: the base URL where its kind has a
 *  default endpoint, the temperature where its kind takes one, the length of
 *  an answer and, where its kind can be told, reasoning. */
export function AdvancedSettings({
  form,
  tools,
  spec,
  baseUrl,
}: Readonly<ProviderFieldsProps & { spec: Spec; baseUrl: ReactNode }>) {
  const t = useT();
  return (
    <Disclosure.Root>
      <Disclosure.Trigger>{t('admin.aiAdvanced')}</Disclosure.Trigger>
      <Box gap={16}>
        {baseUrl}
        {NUMBERS.filter((setting) => setting.shown(spec)).map((setting) => (
          <NumberRow key={setting.label} form={form} tools={tools} setting={setting} />
        ))}
        {spec.reasoningHint ? (
          <ReasoningRow form={form} tools={tools} hint={t(spec.reasoningHint)} />
        ) : null}
      </Box>
    </Disclosure.Root>
  );
}
