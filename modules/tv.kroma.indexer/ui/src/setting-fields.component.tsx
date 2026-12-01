import { useT } from '@kromatv/module-sdk';
import { Field, Row, Select, Switch, Text } from '@kromatv/ui/kit';
import type { IndexerDefinitionSettingView } from './api.gen';
import { isFormField } from './builtin-indexer-values';

type SettingProps = Readonly<{
  setting: IndexerDefinitionSettingView;
  value: string;
  onChange: (value: string) => void;
  kept: boolean;
}>;

/** The form fields of a definition's settings, an `info` one excepted. */
export function SettingFields({
  settings,
  values,
  kept,
  onChange,
}: Readonly<{
  settings: readonly IndexerDefinitionSettingView[];
  values: Readonly<Record<string, string>>;
  kept: readonly string[];
  onChange: (name: string, value: string) => void;
}>) {
  return settings
    .filter(isFormField)
    .map((s) => (
      <SettingField
        key={s.name}
        setting={s}
        value={values[s.name] ?? ''}
        onChange={(v) => onChange(s.name, v)}
        kept={kept.includes(s.name)}
      />
    ));
}

function SettingField(props: SettingProps) {
  if (props.setting.kind === 'checkbox') {
    return <CheckboxSetting {...props} />;
  }
  if (props.setting.kind === 'select') {
    return <SelectSetting {...props} />;
  }
  if (props.setting.kind === 'password') {
    return <SecretSetting {...props} />;
  }
  return <TextSetting {...props} />;
}

function CheckboxSetting({ setting, value, onChange }: SettingProps) {
  return (
    <Row between gap={16} mb={16}>
      <Text variant="label" shrink={1} minW={0}>
        {setting.label}
      </Text>
      <Switch
        checked={value === 'true'}
        onCheckedChange={(v) => onChange(v ? 'true' : 'false')}
        label={setting.label}
      />
    </Row>
  );
}

function SelectSetting({ setting, value, onChange }: SettingProps) {
  return (
    <Field.Root label={setting.label} mb={16}>
      <Select.Root label={setting.label} value={value} onValueChange={onChange}>
        <Select.Trigger />
        {setting.options.map((option) => (
          <Select.Item key={option.value} value={option.value}>
            {option.label}
          </Select.Item>
        ))}
      </Select.Root>
    </Field.Root>
  );
}

function SecretSetting({ setting, value, onChange, kept }: SettingProps) {
  const t = useT();
  return (
    <Field.Root label={setting.label} value={value} onValueChange={onChange} mb={16}>
      <Field.Input type="password" />
      {kept ? <Field.Hint>{t('indexers.apiKeyKept')}</Field.Hint> : null}
    </Field.Root>
  );
}

function TextSetting({ setting, value, onChange }: SettingProps) {
  return (
    <Field.Root label={setting.label} value={value} onValueChange={onChange} mb={16}>
      <Field.Input />
    </Field.Root>
  );
}
