import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { useStyles } from '#ui/core';
import { panel, VALUE_ROW_FOCUS } from './panel-style';
import { usePanelText } from './panel-text.hook';
import { StepArrow } from './step-arrow.component';
import { type Step, stepKeys } from './step-keys';

interface AppearanceRowProps {
  label: string;
  autoFocus: boolean;
  onStep: (step: Step) => void;
  children: ReactNode;
}

/** A value row, one control the remote walks: Left and Right step its value, the
 * arrows do the same for a pointer. */
export function AppearanceRow({
  label,
  autoFocus,
  onStep,
  children,
}: Readonly<AppearanceRowProps>) {
  const s = useStyles(panel);
  const text = usePanelText();

  return (
    <Focusable
      // oxlint-disable-next-line jsx-a11y/aria-role -- React Native's vocabulary, not ARIA's - react-native-web renders `adjustable` as the ARIA `slider`.
      role="adjustable"
      label={label}
      autoFocus={autoFocus}
      onKey={stepKeys(onStep)}
      states={VALUE_ROW_FOCUS}
      style={s.valueRow}
    >
      {({ focused }) => (
        <>
          <Box row align="center" between mb={11}>
            <Text style={text.section}>{label}</Text>
            <Arrows label={label} lit={focused} onStep={onStep} />
          </Box>
          {children}
        </>
      )}
    </Focusable>
  );
}

function Arrows({
  label,
  lit,
  onStep,
}: Readonly<{ label: string; lit: boolean; onStep: (step: Step) => void }>) {
  const face = (icon: IconName) => (
    <Icon name={icon} size={24} thickness={2.2} color={lit ? 'accentText' : 'textDim'} />
  );

  return (
    <Box row align="center" gap={16}>
      <StepArrow to="back" label={label} onStep={onStep}>
        {face}
      </StepArrow>
      <StepArrow to="on" label={label} onStep={onStep}>
        {face}
      </StepArrow>
    </Box>
  );
}
