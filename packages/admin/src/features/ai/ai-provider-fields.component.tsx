import { useT } from '@kromatv/ui';
import { Box, Button, Combobox, Field, Select, styles } from '@kromatv/ui/kit';
import { AdvancedSettings } from '#admin/features/ai/ai-provider-advanced.component';
import {
  BASE_HINT_KEY,
  MODEL_PLACEHOLDER,
  PROVIDER_BASE,
  PROVIDER_KINDS,
  SPARE_HINT_KEY,
  SPEC,
  SPEC_OPENAI,
  type Spec,
} from '#admin/features/ai/ai-provider-spec';
import type { ProviderFieldsProps } from '#admin/features/ai/ai-provider-tools.hook';

const s = styles({
  mono: { fontFamily: 'monospace' },
  beside: { gap: 10, '@md': { row: true } },
});

interface ModelPickerProps {
  models: readonly string[];
  value: string;
  onPick: (model: string) => void;
  placeholder?: string;
}

function ModelPicker({ models, value, onPick, placeholder }: Readonly<ModelPickerProps>) {
  return (
    <Combobox.Root value={value} onValueChange={onPick} placeholder={placeholder}>
      {models.map((model) => (
        <Combobox.Item key={model} value={model} />
      ))}
    </Combobox.Root>
  );
}

function ModelField({ form, tools }: Readonly<ProviderFieldsProps>) {
  const t = useT();
  const count = tools.models.length;
  return (
    <Field.Root label={t('admin.aiModel')}>
      <Box style={s.beside}>
        <Box grow={1} shrink={1} minW={0}>
          <ModelPicker
            models={tools.models}
            value={form.model}
            onPick={(model) => tools.set({ model })}
            placeholder={MODEL_PLACEHOLDER[form.provider] ?? 'qwen2.5:1.5b-instruct'}
          />
        </Box>
        <Button
          variant="glass"
          label={tools.busy === 'models' ? t('admin.aiLoading') : t('admin.aiLoadModels')}
          icon="reload"
          onPress={tools.loadModels}
          disabled={tools.busy !== 'idle'}
        />
      </Box>
      <Field.Hint>
        {count > 0 ? t('admin.aiModelsCount', { count }) : t('admin.aiModelHint')}
      </Field.Hint>
    </Field.Root>
  );
}

function SpareModelField({ form, tools }: Readonly<ProviderFieldsProps>) {
  const t = useT();
  return (
    <Field.Root label={`${t('admin.aiSpareModel')} · ${t('admin.aiOptional')}`}>
      <ModelPicker
        models={tools.models}
        value={form.spareModel}
        onPick={(spareModel) => tools.set({ spareModel })}
      />
      <Field.Hint>{t(SPARE_HINT_KEY[form.provider] ?? 'admin.aiSpareModelHint')}</Field.Hint>
    </Field.Root>
  );
}

function NameField({ form, tools }: Readonly<ProviderFieldsProps>) {
  const t = useT();
  return (
    <Field.Root label={t('admin.aiProviderName')}>
      <Field.Input
        icon="tag"
        value={form.name}
        onValueChange={(name) => tools.set({ name })}
        placeholder={t('admin.aiProviderNamePlaceholder')}
      />
    </Field.Root>
  );
}

function KindField({ form, tools }: Readonly<ProviderFieldsProps>) {
  const t = useT();
  return (
    <Field.Root label={t('admin.aiProvider')}>
      <Select.Root
        label={t('admin.aiProvider')}
        value={form.provider}
        onValueChange={tools.setKind}
      >
        <Select.Trigger />
        {PROVIDER_KINDS.map((kind) => (
          <Select.Item key={kind.value} value={kind.value} label={t(kind.labelKey)} />
        ))}
      </Select.Root>
    </Field.Root>
  );
}

function BaseUrlField({ form, tools }: Readonly<ProviderFieldsProps>) {
  const t = useT();
  return (
    <Field.Root label={t('admin.aiBaseUrl')}>
      <Field.Input
        icon="world"
        value={form.baseUrl}
        onValueChange={(baseUrl) => tools.set({ baseUrl })}
        placeholder={PROVIDER_BASE[form.provider] || 'http://localhost:11434/v1'}
        textStyle={s.mono}
      />
      <Field.Hint>{t(BASE_HINT_KEY[form.provider] ?? 'admin.aiBaseUrlHint')}</Field.Hint>
    </Field.Root>
  );
}

function KeyField({ form, tools, spec }: Readonly<ProviderFieldsProps & { spec: Spec }>) {
  const t = useT();
  const need = spec.apiKey === 'required' ? t('admin.aiRequired') : t('admin.aiOptional');
  return (
    <Field.Root label={`${t('admin.aiApiKey')} · ${need}`}>
      <Field.Input
        type="password"
        icon="key"
        value={form.apiKey}
        onValueChange={(apiKey) => tools.set({ apiKey })}
        placeholder={form.hasApiKey ? t('admin.aiApiKeyKeep') : 'sk-…'}
        textStyle={s.mono}
      />
      <Field.Hint>{t('admin.aiApiKeyHint')}</Field.Hint>
    </Field.Root>
  );
}

/** A provider's form: its name, kind, endpoint, key and model, then the
 *  advanced settings its kind has. */
export function ProviderFields({ form, tools }: Readonly<ProviderFieldsProps>) {
  const spec = SPEC[form.provider] ?? SPEC_OPENAI;
  const baseUrl = <BaseUrlField form={form} tools={tools} />;
  return (
    <>
      <NameField form={form} tools={tools} />
      <KindField form={form} tools={tools} />
      {spec.baseUrl === 'required' ? baseUrl : null}
      <KeyField form={form} tools={tools} spec={spec} />
      <ModelField form={form} tools={tools} />
      <SpareModelField form={form} tools={tools} />
      <AdvancedSettings
        form={form}
        tools={tools}
        spec={spec}
        baseUrl={spec.baseUrl === 'advanced' ? baseUrl : null}
      />
    </>
  );
}
