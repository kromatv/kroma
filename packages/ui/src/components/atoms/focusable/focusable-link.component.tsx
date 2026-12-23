import type { ReactNode } from 'react';
import { hostRole } from '#ui/lib/a11y/control-role';
import { GROUNDED, LIFTED } from '#ui/lib/focus/focus-lift';
import { cloneHost } from '#ui/lib/parts/slot.component';
import { useCoatStack } from './use-coat-stack.hook';
import { stateOf } from './focusable-content';
import { hostFor } from './focusable-delegate';
import type { ControlAt } from './use-control.hook';

// One click handler, the delegate's. A second would navigate twice, and would
// take the cmd, ctrl, shift and middle clicks the browser answers itself.
function LinkForm({ at }: Readonly<{ at: ControlAt }>): ReactNode {
  const { focus, host, look, pointer } = at;
  const { focused } = focus;
  const { hovered, pressed } = pointer;
  const painted = useCoatStack(look, {
    base: look.paint.dressed,
    lift: focused ? LIFTED : GROUNDED,
    hovered,
    pressed,
  });
  return cloneHost(hostFor(at.children, stateOf(at, { focused, pressed })), {
    ref: host.setBox,
    style: painted,
    accessibilityRole: hostRole(host.role),
    accessibilityLabel: host.label,
    ...host.a11yState,
    onLayout: host.onLayout,
    onFocus: focus.take,
    onBlur: focus.lose,
    onPointerEnter: pointer.onHoverIn,
    onPointerLeave: pointer.onHoverOut,
    onPointerDown: pointer.onPointerDown,
    onPointerUp: pointer.onPointerUp,
    onPointerCancel: pointer.onPointerUp,
  });
}

export { LinkForm };
