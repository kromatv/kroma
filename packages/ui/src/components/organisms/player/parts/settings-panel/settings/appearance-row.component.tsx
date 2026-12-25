import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { panel } from './panel-style';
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
  const text = usePanelText();

  return (
    <Focusable
      // oxlint-disable-next-line jsx-a11y/aria-role -- React Native's vocabulary, not ARIA's - react-native-web renders `adjustable` as the ARIA `slider`.
      role="adjustable"
      label={label}
      autoFocus={autoFocus}
      onKey={stepKeys(onStep)}
      style={panel.valueRow}
    >
      <Box row align="center" between mb={11}>
        <Text style={text.section}>{label}</Text>
        <Arrows label={label} onStep={onStep} />
      </Box>
      {children}
    </Focusable>
  );
}

function Arrows({ label, onStep }: Readonly<{ label: string; onStep: (step: Step) => void }>) {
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

function ArrowFace({ icon }: Readonly<{ icon: IconName }>) {
  return <Icon name={icon} size={24} thickness={2.2} style={s.arrow} />;
}

const face = (icon: IconName) => <ArrowFace icon={icon} />;

const s = styles({ arrow: { color: 'textDim', 'group:focus': { color: 'accentText' } } });
