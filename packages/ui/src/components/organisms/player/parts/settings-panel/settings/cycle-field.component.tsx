import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { ROW_INSET } from './panel-style';
import { usePanelText } from './panel-text.hook';
import { StepArrow } from './step-arrow.component';
import { type Step, stepKeys } from './step-keys';

const ARROW_SIZE = 28;

interface CycleFieldProps {
  label: string;
  value: string;
  onStep: (step: Step) => void;
}

/** A left-value-right cycle field: up/down move between fields, left/right
 * change this one. */
export function CycleField({ label, value, onStep }: Readonly<CycleFieldProps>) {
  const text = usePanelText();

  return (
    <Focusable
      // oxlint-disable-next-line jsx-a11y/aria-role -- React Native's vocabulary, not ARIA's - react-native-web renders `adjustable` as the ARIA `slider`.
      role="adjustable"
      label={`${label}: ${value}`}
      onKey={stepKeys(onStep)}
      style={s.row}
    >
      <Text style={[text.label, s.label]}>{label}</Text>
      <Stepper label={label} value={value} onStep={onStep} />
    </Focusable>
  );
}

function Stepper({ label, value, onStep }: Readonly<CycleFieldProps>) {
  const text = usePanelText();

  return (
    <Box row align="center" gap={16}>
      <StepArrow to="back" label={label} onStep={onStep}>
        {face}
      </StepArrow>
      <Text style={[text.strong, s.value]}>{value}</Text>
      <StepArrow to="on" label={label} onStep={onStep}>
        {face}
      </StepArrow>
    </Box>
  );
}

// A drawn glyph, not a typed one: `◀` is a character the platform's font may
// not carry, and on a television it landed at whatever weight and baseline that
// font decided.
function ArrowFace({ icon }: Readonly<{ icon: IconName }>) {
  return (
    <Box style={s.arrow}>
      <Icon name={icon} size={ARROW_SIZE} color="accentText" />
    </Box>
  );
}

const face = (icon: IconName) => <ArrowFace icon={icon} />;

const s = styles({
  row: {
    row: true,
    align: 'center',
    between: true,
    gap: 18,
    radius: 'xl',
    px: ROW_INSET,
    py: 18,
    bg: 'tint/4',
    ':focus': { bg: 'tint/8' },
  },
  label: { color: 'textMuted' },
  value: { minW: 180, textAlign: 'center' },
  arrow: { px: 4, opacity: 0.45, 'group:focus': { opacity: 1 } },
});
