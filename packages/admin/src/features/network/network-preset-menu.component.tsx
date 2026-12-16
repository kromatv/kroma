import { useT } from '@kromatv/ui';
import { Button, type ButtonProps, Menu } from '@kromatv/ui/kit';
import { RULE_PRESETS, type RulePreset } from '#admin/features/network/network-presets';

interface PresetMenuProps {
  onPick: (preset: RulePreset) => void;
  size?: ButtonProps['size'];
}

export function PresetMenu({ onPick, size }: Readonly<PresetMenuProps>) {
  const t = useT();
  return (
    <Menu.Root label={t('network.presets')} align="end">
      <Menu.Trigger
        render={(bind) => (
          <Button
            ref={bind.ref}
            variant="outline"
            size={size}
            icon="wand"
            label={t('network.presets')}
            onPress={bind.onPress}
          />
        )}
      />
      {RULE_PRESETS.map((one) => (
        <Menu.Item key={one.preset} onSelect={() => onPick(one.preset)}>
          {t(one.labelKey)}
        </Menu.Item>
      ))}
    </Menu.Root>
  );
}
