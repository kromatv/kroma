import { type RefObject, useCallback } from 'react';
import type { View } from 'react-native';
import { setRef } from '#ui/lib/parts/slot.component';
import { useHoverPassthrough } from '#ui/lib/pointer/hover-passthrough.hook';
import { a11yActions } from '#ui/lib/a11y/a11y';
import { claimProps } from './focusable-a11y';
import type { FocusableProps } from './focusable-types';

const DISABLED = { disabled: true };

// A callback ref, so it binds again when the control swaps its host element: a
// disabled <Focusable> renders a different one.
function useBoxRef(box: RefObject<View | null>, ref: FocusableProps['ref']) {
  const passthrough = useHoverPassthrough<View>();
  return useCallback(
    (view: View | null) => {
      passthrough(view);
      setRef(box, view);
      setRef(ref, view);
    },
    [box, passthrough, ref],
  );
}

/** What a control tells its own element: its ref, what it is, its name and the
 *  state it claims. */
export function useControlHost(props: FocusableProps, box: RefObject<View | null>) {
  const { asChild, href, checked, selected, expanded, pressed, busy, value, current } = props;
  const setBox = useBoxRef(box, props.ref);
  const claims = { checked, selected, expanded, pressed, busy, ...(props.disabled && DISABLED) };
  const state = claimProps(claims, value, current);
  const offered = props.a11yActions;
  return {
    setBox,
    role: props.role ?? (href || asChild ? 'link' : 'button'),
    href,
    label: props.label,
    onLayout: props.onLayout,
    a11yState: offered ? { ...state, ...a11yActions(offered) } : state,
  };
}
