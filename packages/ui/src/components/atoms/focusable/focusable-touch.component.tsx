import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { useControlledMirror } from '#ui/lib/focus/controlled-focus-mirror.component';
import { GROUNDED, LIFTED } from '#ui/lib/focus/focus-lift';
import { FocusTargetHost, radiusOf } from '#ui/lib/focus/focus-target';
import { splitBoxLayers } from '#ui/lib/style/box-layers';
import { useCoatStack } from './use-coat-stack.hook';
import { contentOf, type Draw } from './focusable-content';
import { TouchPressable } from './touch-pressable.component';
import type { ControlAt } from './use-control.hook';

const IGNORE = () => {};

// Lit by `visible`, never by `controlled`: an uncontrolled control on a browser
// target reports its own DOM focus, and with no coat of its own the page
// sheet's `:focus-visible` rule draws a square outline in its place.
const liftOf = ({ look }: ControlAt) => (look.visible ? LIFTED : GROUNDED);

function useTouch(at: ControlAt, base: StyleProp<ViewStyle>, lift: StyleProp<ViewStyle>) {
  const { controlled, focus, host, look, pointer } = at;
  const { focused, take, lose } = focus;
  const children: Draw = (pressed) => contentOf(at, { focused, pressed });
  return {
    boxRef: useControlledMirror(controlled && focused, host.setBox),
    base: useCoatStack(look, { base, lift, hovered: pointer.hovered, pressed: false }),
    pressedStyle: look.paint.paintedPressed,
    webKeys: at.press.keys?.pressable ?? null,
    href: host.href,
    label: host.label,
    role: host.role,
    a11yState: host.a11yState,
    onLayout: host.onLayout,
    delayLongPress: at.delayLongPress,
    onHoverIn: pointer.onHoverIn,
    onHoverOut: pointer.onHoverOut,
    onFocus: take,
    onBlur: lose,
    hitSlop: at.hitSlop,
    unfocusable: controlled,
    children,
  };
}

function TouchForm({ at }: Readonly<{ at: ControlAt }>): ReactNode {
  const touch = useTouch(at, at.look.paint.dressed, liftOf(at));
  return <TouchPressable {...touch} onPress={at.press.press} onLongPress={at.onLongPress} />;
}

/** A controlled control on Apple TV, where the platform focuses the box around it. */
function HostedForm({ at }: Readonly<{ at: ControlAt }>): ReactNode {
  const { box, face } = splitBoxLayers(at.look.paint.dressed);
  const touch = useTouch(at, face, null);
  return (
    <FocusTargetHost focused={at.focus.focused} radius={radiusOf(face)} style={[box, liftOf(at)]}>
      <TouchPressable {...touch} onPress={IGNORE} />
    </FocusTargetHost>
  );
}

export { HostedForm, TouchForm };
