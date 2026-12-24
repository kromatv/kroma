import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { linkProps, platformRole } from '#ui/lib/a11y/control-role';
import { faceLift } from '#ui/lib/focus/focus-lift';
import { useControlItem } from '#ui/lib/focus/control-item.hook';
import { pointerFace } from '#ui/lib/press/pointer-face';
import { contentOf, type Draw } from './focusable-content';
import { TouchPressable } from './touch-pressable.component';
import { useCoatStack } from './use-coat-stack.hook';
import type { ControlAt } from './use-control.hook';
import { useMirroredFocus } from './use-mirrored-focus.hook';

interface FaceProps {
  at: ControlAt;
  focused: boolean;
  painted: StyleProp<ViewStyle>[];
}

// On a television the Pressable must be `unfocusable`: a view the platform can
// focus swallows the directional presses and the remote goes dead (see
// lib/focus-root).
function faceOf({ at, focused, painted }: Readonly<FaceProps>) {
  const draw: Draw = (pressed) => contentOf(at, { focused, pressed });
  return pointerFace({
    style: painted,
    render: draw,
    renderTouch: (unfocusable) => (
      <TouchPressable
        base={painted}
        pressedStyle={at.look.paint.paintedPressed}
        onPress={at.press.pointerPress}
        onLongPress={at.onLongPress}
        delayLongPress={at.delayLongPress}
        onPressIn={at.pointer.onPointerDown}
        onPressOut={at.pointer.onPointerUp}
        hitSlop={at.hitSlop}
        role={at.host.role}
        a11yState={at.host.a11yState}
        unfocusable={unfocusable}
      >
        {draw}
      </TouchPressable>
    ),
  });
}

const hostProps = ({ host, press }: ControlAt) => ({
  accessibilityRole: platformRole(host.role),
  ...host.a11yState,
  ...linkProps(host.href, host.role),
  ...press.keys?.view,
  accessibilityLabel: host.label,
  onLayout: host.onLayout,
});

function useNavigatorCoats({ focus, look, pointer }: ControlAt) {
  const { dressed, layers } = look.paint;
  return useCoatStack(look, {
    base: layers ? layers.face : dressed,
    lift: faceLift(focus),
    hovered: pointer.hovered,
    pressed: pointer.pressed,
  });
}

function NavigatorForm({ at }: Readonly<{ at: ControlAt }>): ReactNode {
  const { focus, look, pointer, press } = at;
  const painted = useNavigatorCoats(at);
  const mirror = useMirroredFocus(at.host.setBox, focus.take, at.mirror);
  return useControlItem({
    node: {
      ref: press.entry,
      autoFocus: press.isEntry,
      onSelect: press.press,
      onLongSelect: press.longSelect,
      onKey: at.onKey,
      preferred: at.preferred,
      onFocus: mirror.focus,
      onBlur: focus.lose,
    },
    painted,
    layers: look.paint.layers,
    focused: focus.focused,
    pressed: pointer.pressed,
    viewProps: { ...hostProps(at), ref: mirror.ref },
    pointer,
    render: (focused, pressed) => contentOf(at, { focused, pressed }),
    renderFace: (focused, face) => faceOf({ at, focused, painted: face }),
  });
}

export { NavigatorForm };
