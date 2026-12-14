import { MinAvailability, MonitorPreset } from '@kromatv/client/monitoring';
import { useT } from '@kromatv/ui';
import { SettingLine } from '@kromatv/module-sdk';
import { Select, type SelectTriggerVariant, Switch } from '@kromatv/ui/kit';

export function usePresetLabel(): (preset: MonitorPreset) => string {
  const t = useT();
  return (preset) => t(`monitoring.preset.${preset}`);
}

export function PresetSelect({
  value,
  onChange,
  disabled,
  variant = 'field',
}: Readonly<{
  value: MonitorPreset | null;
  onChange: (next: MonitorPreset) => void;
  disabled?: boolean;
  variant?: SelectTriggerVariant;
}>) {
  const t = useT();
  const label = usePresetLabel();
  return (
    <Select.Root
      label={t('monitoring.preset')}
      placeholder={t('monitoring.presetCustom')}
      value={value ?? ''}
      onValueChange={(next) => onChange(MonitorPreset.parse(next))}
      disabled={disabled}
    >
      <Select.Trigger variant={variant} block={variant === 'field'} />
      {MonitorPreset.options.map((preset) => (
        <Select.Item key={preset} value={preset} label={label(preset)} />
      ))}
    </Select.Root>
  );
}

export function AvailabilitySelect({
  value,
  onChange,
  disabled,
}: Readonly<{
  value: MinAvailability;
  onChange: (next: MinAvailability) => void;
  disabled?: boolean;
}>) {
  const t = useT();
  return (
    <Select.Root
      label={t('monitoring.minAvailability')}
      value={value}
      onValueChange={(next) => onChange(MinAvailability.parse(next))}
      disabled={disabled}
    >
      <Select.Trigger variant="plain" />
      {MinAvailability.options.map((option) => (
        <Select.Item key={option} value={option} label={t(`monitoring.avail.${option}`)} />
      ))}
    </Select.Root>
  );
}

export function SpecialsSwitch({
  checked,
  onChange,
  hint,
  disabled,
}: Readonly<{
  checked: boolean;
  onChange: (next: boolean) => void;
  hint?: string;
  disabled?: boolean;
}>) {
  const t = useT();
  return (
    <SettingLine label={t('monitoring.specials')} hint={hint}>
      <Switch
        checked={checked}
        onCheckedChange={onChange}
        label={t('monitoring.specials')}
        disabled={disabled}
      />
    </SettingLine>
  );
}
