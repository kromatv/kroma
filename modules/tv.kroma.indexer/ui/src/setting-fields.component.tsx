import { useT } from '@kromatv/module-sdk';
import { Field, Row, Select, Switch, Text } from '@kromatv/ui/kit';
import type { IndexerDefinitionSettingView } from './api.gen';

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
    .filter((s) => !s.kind.startsWith('info'))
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
  return props.setting.kind === 'select' ? (
    <SelectSetting {...props} />
  ) : (
    <TextSetting {...props} />
  );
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

function TextSetting({ setting, value, onChange, kept }: SettingProps) {
  const t = useT();
  const isSecret = setting.kind === 'password';
  return (
    <Field.Root label={setting.label} value={value} onValueChange={onChange} mb={16}>
      <Field.Input type={isSecret ? 'password' : undefined} />
      {isSecret && kept ? <Field.Hint>{t('indexers.apiKeyKept')}</Field.Hint> : null}
    </Field.Root>
  );
}
