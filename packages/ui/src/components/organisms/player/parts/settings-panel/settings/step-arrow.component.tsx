import type { ReactNode } from 'react';
import { Pressable } from 'react-native';
import type { IconName } from '#ui/components/atoms/icon';
import { VIRTUAL_FOCUS } from '#ui/lib/player/virtual-focus';
import { useT } from '#ui/services/i18n';
import type { Step } from './step-keys';

const ARROWS = {
  back: { step: -1, icon: 'chevron-left', verb: 'common.decrease' },
  on: { step: 1, icon: 'chevron-right', verb: 'common.increase' },
} as const;

interface StepArrowProps {
  to: keyof typeof ARROWS;
  /** The row it steps. */
  label: string;
  onStep: (step: Step) => void;
  children: (icon: IconName) => ReactNode;
}

/** What a pointer presses to step a row the remote steps with Left and Right. */
export function StepArrow({ to, label, onStep, children }: Readonly<StepArrowProps>) {
  const t = useT();
  const { step, icon, verb } = ARROWS[to];

  return (
    <Pressable
      {...VIRTUAL_FOCUS}
      onPress={() => onStep(step)}
      accessibilityRole="button"
      accessibilityLabel={`${t(verb)} ${label}`}
    >
      {children(icon)}
    </Pressable>
  );
}
