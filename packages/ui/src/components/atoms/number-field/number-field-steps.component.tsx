import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { bySize, type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { useTDefault } from '#ui/services/i18n';
import type { NumberBounds } from './number-entry';

interface NumberFieldStepsProps extends NumberBounds {
  value: number;
  size?: ControlSize;
  onNudge: (direction: -1 | 1) => void;
}

/** The two stacked buttons of a numeric entry, each off at its own bound. */
export function NumberFieldSteps({
  value,
  min = -Infinity,
  max = Infinity,
  size,
  onNudge,
}: Readonly<NumberFieldStepsProps>) {
  const t = useTDefault();
  return (
    <Box>
      <Step
        icon="chevron-up"
        size={size}
        label={t('common.increase')}
        disabled={value >= max}
        onPress={() => onNudge(1)}
      />
      <Step
        icon="chevron-down"
        size={size}
        label={t('common.decrease')}
        disabled={value <= min}
        onPress={() => onNudge(-1)}
      />
    </Box>
  );
}

interface StepProps {
  icon: IconName;
  size?: ControlSize;
  label: string;
  disabled: boolean;
  onPress: () => void;
}

function Step({ icon, size, label, disabled, onPress }: Readonly<StepProps>) {
  const s = useStyles(sDefinition);
  const entryDefaults = useEntryDefaults();
  return (
    <Focusable
      label={label}
      disabled={disabled}
      onPress={onPress}
      ring="inside"
      style={[s.step, s[size ?? entryDefaults.size]]}
      states={STEP_STATES}
    >
      <Icon name={icon} size={12} thickness={2.6} color={disabled ? 'text/25' : 'textMuted'} />
    </Focusable>
  );
}

const STEP_STATES = { hover: { bg: 'tint/10' } } as const;

const sDefinition = styles({
  step: { w: 24, center: true, radius: 'xs' },
  ...bySize((m) => ({ h: Math.floor((m.line - 2) / 2) })),
});
