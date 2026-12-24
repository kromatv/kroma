import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { styles, useStyles } from '#ui/core';
import { ROW_INSET, VALUE_ROW_FOCUS } from './panel-style';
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
  const s = useStyles(definition);
  const text = usePanelText();

  return (
    <Focusable
      // oxlint-disable-next-line jsx-a11y/aria-role -- React Native's vocabulary, not ARIA's - react-native-web renders `adjustable` as the ARIA `slider`.
      role="adjustable"
      label={`${label}: ${value}`}
      onKey={stepKeys(onStep)}
      states={VALUE_ROW_FOCUS}
      style={s.row}
    >
      {({ focused }) => (
        <>
          <Text style={[text.label, s.label]}>{label}</Text>
          <Stepper label={label} value={value} lit={focused} onStep={onStep} />
        </>
      )}
    </Focusable>
  );
}

function Stepper({ label, value, lit, onStep }: Readonly<CycleFieldProps & { lit: boolean }>) {
  const s = useStyles(definition);
  const text = usePanelText();
  const face = (icon: IconName) => <ArrowFace icon={icon} lit={lit} />;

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
function ArrowFace({ icon, lit }: Readonly<{ icon: IconName; lit: boolean }>) {
  const s = useStyles(definition);

  return (
    <Box style={[s.arrow, lit ? s.lit : s.dim]}>
      <Icon name={icon} size={ARROW_SIZE} color="accentText" />
    </Box>
  );
}

const definition = styles({
  dim: { opacity: 0.45 },
  lit: { opacity: 1 },
  row: {
    row: true,
    align: 'center',
    between: true,
    gap: 18,
    radius: 'xl',
    px: ROW_INSET,
    py: 18,
    bg: 'tint/4',
  },
  label: { color: 'textMuted' },
  value: { minW: 180, textAlign: 'center' },
  arrow: { px: 4 },
});
