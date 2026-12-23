import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { useLineKeys } from '#ui/lib/language/direction';
import { CONTROL } from '#ui/lib/field/field-shell';
import { FocusColumn, FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { seekStep } from './step-order';
import { stepShape, useStepperPart } from './stepper-context';
import type { StepperFlow } from './use-steps.hook';

interface StepperListProps {
  /** The steps, at any depth: a `<Stepper.Item>` joins the flow by rendering,
   *  so a component of your own holding them works. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

const ARROW = { left: 'ArrowLeft', right: 'ArrowRight' } as const;

function useArrowKeys(flow: StepperFlow) {
  const { back, ahead } = useLineKeys();
  const ways: Readonly<Record<string, -1 | 1>> = {
    [ARROW[back]]: -1,
    [ARROW[ahead]]: 1,
    ArrowUp: -1,
    ArrowDown: 1,
  };
  return (event: { nativeEvent: { key: string } }) => {
    const delta = ways[event.nativeEvent.key];
    if (delta === undefined) {
      return;
    }
    const step = flow.steps[seekStep(flow.steps, { from: flow.index, delta }, flow.reachable)];
    if (step !== undefined) {
      flow.goTo(step);
    }
  };
}

// The row grows to fill what holds it, so the rules between the steps have
// something to stretch into: a <FocusRegion> would leave it at its minimum.
const LINE = {
  horizontal: { row: true, align: 'center', grow: 1 },
  vertical: { row: false, align: 'stretch', gap: 0 },
} as const;

/** The indicator: the steps in order, with the rule between them. The arrow
 *  keys walk it and stop at its ends, since a sequence has a first step and a
 *  last one. */
function List({ children, style }: Readonly<StepperListProps>) {
  const { flow, size, orientation, label } = useStepperPart('List');
  const onKeyDown = useArrowKeys(flow);
  const Group = orientation === 'vertical' ? FocusColumn : FocusRegion;
  return (
    <Group>
      <Box
        gap={stepShape(CONTROL[size]).gap}
        {...LINE[orientation]}
        role="tablist"
        accessibilityLabel={label}
        onKeyDown={onKeyDown}
        style={style}
      >
        {children}
      </Box>
    </Group>
  );
}

export type { StepperListProps };
export { List };
