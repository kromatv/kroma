import type { RefObject } from 'react';
import type { View } from 'react-native';
import type { FocusServices } from '#ui/lib/focus/focus-services';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import { useFocusVisibleBy } from '#ui/lib/focus/focus-visible.hook';
import { useCanPress } from '#ui/lib/press/control-platform';
import { useFocusScale } from '#ui/lib/press/focus-transition.hook';
import { useFocusablePaint } from './focusable-paint';
import type { FocusableProps } from './focusable-types';
import { useRingOwner } from './use-ring-owner.hook';

interface LookState {
  focused: boolean;
  hovered: boolean;
  dip: number;
  source: FocusServices['source'];
  box: RefObject<View | null>;
}

// A television's press sinks the control and leaves it the colours the focus
// gave it: a darker fill there reads as a control that went out.
function usePressLook({ focusScale = 1 }: FocusableProps, dip: number) {
  const sinks = useEntryDefaults().size === 'tv';
  const paints = useCanPress();
  return { scale: sinks ? focusScale * dip : focusScale, canPress: paints && !sinks };
}

/** How a control looks in its live state: its ring, its scale and its paint. */
export function useControlLook(
  props: FocusableProps,
  { focused, hovered, dip, source, box }: LookState,
) {
  const { onPress, asChild, ring: asked = true, label } = props;
  const inert = Boolean(props.inert);
  const keyed = useFocusVisibleBy(focused, source.focusHidden);
  const visible = keyed && (hovered || !source.pointerDriving());
  const { scale, canPress } = usePressLook(props, dip);
  const animated = useFocusScale(focused || hovered, scale);
  const ring = useRingOwner({ ring: asked, visible, hovered, inert, box, label });
  const paint = useFocusablePaint({
    recipe: props.sv,
    beneath: ring.corner,
    vars: props.vars,
    states: props.states,
    style: props.style,
    hovered,
    focusVisible: visible,
    disabled: Boolean(props.disabled),
    inert,
    canPress,
    actionable: Boolean(onPress ?? asChild),
  });
  return { visible, animated, ring, paint };
}

/** @see useControlLook */
export type ControlLook = ReturnType<typeof useControlLook>;
