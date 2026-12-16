import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  Combobox,
  Divider,
  Field,
  Row,
  Select,
  styles,
  useStyles,
} from '@kromatv/ui/kit';
import { CardActions } from '#admin/features/ai/ai-provider-actions.component';
import { AdvancedSettings } from '#admin/features/ai/ai-provider-advanced.component';
import {
  BASE_HINT_KEY,
  MODEL_PLACEHOLDER,
  PROVIDER_BASE,
  PROVIDER_KINDS,
  SPEC,
  SPEC_OPENAI,
  type Spec,
} from '#admin/features/ai/ai-provider-spec';
import type { ProviderFieldsProps } from '#admin/features/ai/ai-provider-tools.hook';

const sDefinition = styles({
  mono: { fontFamily: 'monospace' },
});

function ModelPicker({ form, tools }: Readonly<ProviderFieldsProps>) {
  return (
    <Box w={288} grow={1} maxW={480}>
      <Combobox.Root
        value={form.model}
        onValueChange={(model) => tools.set({ model })}
        placeholder={MODEL_PLACEHOLDER[form.provider] ?? 'qwen2.5:1.5b-instruct'}
      >
        {tools.models.map((model) => (
          <Combobox.Item key={model} value={model} />
        ))}
      </Combobox.Root>
    </Box>
  );
}

function ModelField({ form, tools }: Readonly<ProviderFieldsProps>) {
  const t = useT();
  const count = tools.models.length;
  return (
    <Field.Root label={t('admin.aiModel')} mb={16}>
      <Row wrap gap={8}>
        <ModelPicker form={form} tools={tools} />
        <Button
          variant="glass"
          size="sm"
          label={tools.busy === 'models' ? t('admin.aiLoading') : t('admin.aiLoadModels')}
          icon="reload"
          onPress={tools.loadModels}
          disabled={tools.busy !== 'idle'}
        />
      </Row>
      <Field.Hint>
        {count > 0 ? t('admin.aiModelsCount', { count }) : t('admin.aiModelHint')}
      </Field.Hint>
    </Field.Root>
  );
}

function NameField({ form, tools }: Readonly<ProviderFieldsProps>) {
  const t = useT();
  return (
    <Field.Root label={t('admin.aiProviderName')} maxW={480} mb={16}>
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
    <Field.Root label={t('admin.aiProvider')} maxW={480} mb={16}>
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
      <Field.Hint>{t('admin.aiProviderHint')}</Field.Hint>
    </Field.Root>
  );
}

function BaseUrlField({ form, tools }: Readonly<ProviderFieldsProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Field.Root label={t('admin.aiBaseUrl')} maxW={480} mb={16}>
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
  const s = useStyles(sDefinition);
  const t = useT();
  const need = spec.apiKey === 'required' ? t('admin.aiRequired') : t('admin.aiOptional');
  return (
    <Field.Root label={`${t('admin.aiApiKey')} · ${need}`} maxW={480} mb={16}>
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

interface ProviderBodyProps extends ProviderFieldsProps {
  isDefault: boolean;
  onSetDefault: () => void;
  onRemove: () => void;
}

/** An open provider card: its name, kind, endpoint, key and model, the
 *  advanced settings its kind has, and its actions. */
export function ProviderBody({ form, tools, ...actions }: Readonly<ProviderBodyProps>) {
  const spec = SPEC[form.provider] ?? SPEC_OPENAI;
  const baseUrl = <BaseUrlField form={form} tools={tools} />;
  return (
    <>
      <Divider />
      <Box px={20} pt={20}>
        <NameField form={form} tools={tools} />
        <KindField form={form} tools={tools} />
        {spec.baseUrl === 'required' ? baseUrl : null}
        <KeyField form={form} tools={tools} spec={spec} />
        <ModelField form={form} tools={tools} />
        <AdvancedSettings
          form={form}
          tools={tools}
          spec={spec}
          baseUrl={spec.baseUrl === 'advanced' ? baseUrl : null}
        />
        <CardActions tools={tools} {...actions} />
      </Box>
    </>
  );
}
