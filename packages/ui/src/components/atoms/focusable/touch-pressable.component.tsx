import type { ReactNode, Ref } from 'react';
import {
  type Insets,
  type LayoutChangeEvent,
  type StyleProp,
  type View,
  type ViewStyle,
} from 'react-native';
import { useControlDip } from '#ui/lib/press/control-platform';
import { linkProps, platformRole } from '#ui/lib/a11y/control-role';
import { UNFOCUSABLE } from '#ui/lib/focus/focus-types';
import type { PressScale } from '#ui/lib/press/press-dip';
import { PressHost } from '#ui/lib/press/press-host';
import type { A11yState, FocusRole, WebKeys } from './focusable-types';
import { useFingerTarget } from './use-finger-target.hook';
import { useLatestPress } from './use-latest-press.hook';

// The press dip measures the box too; both readings come off one element.
function boxLayout(
  dip: PressScale,
  own: ((event: LayoutChangeEvent) => void) | undefined,
): ((event: LayoutChangeEvent) => void) | undefined {
  const measure = dip.onLayout;
  if (!measure) {
    return own;
  }
  return (event: LayoutChangeEvent) => {
    measure(event);
    own?.(event);
  };
}

const both = (first: () => void, second?: () => void) => () => {
  first();
  second?.();
};

function TouchPressable({
  base,
  pressedStyle,
  onPress,
  onLongPress,
  delayLongPress,
  onHoverIn,
  onHoverOut,
  onFocus,
  onBlur,
  onLayout,
  onPressIn,
  onPressOut,
  hitSlop,
  unfocusable = false,
  label,
  role = 'button',
  a11yState,
  webKeys,
  href,
  boxRef,
  children,
}: Readonly<{
  base: StyleProp<ViewStyle>[];
  pressedStyle?: StyleProp<ViewStyle>;
  onPress: () => void;
  onLongPress?: () => void;
  delayLongPress?: number;
  onHoverIn?: () => void;
  onHoverOut?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
  onPressIn?: () => void;
  onPressOut?: () => void;
  hitSlop?: number | Insets;
  unfocusable?: boolean;
  label?: string;
  role?: FocusRole;
  a11yState: A11yState;
  webKeys?: WebKeys;
  href?: string;
  boxRef?: Ref<View>;
  children: (pressed: boolean) => ReactNode;
}>) {
  const dip = useControlDip();
  const target = useFingerTarget(hitSlop, boxLayout(dip, onLayout));
  const press = useLatestPress(onPress);
  return (
    <PressHost
      ref={boxRef}
      {...(unfocusable ? UNFOCUSABLE : (webKeys ?? null))}
      accessibilityRole={platformRole(role)}
      {...linkProps(href, role)}
      {...a11yState}
      accessibilityLabel={label}
      onPress={press}
      onLongPress={onLongPress}
      delayLongPress={delayLongPress}
      onHoverIn={onHoverIn}
      onHoverOut={onHoverOut}
      onFocus={onFocus}
      onBlur={onBlur}
      hitSlop={target.hitSlop}
      onLayout={target.onLayout}
      onPressIn={both(dip.onPressIn, onPressIn)}
      onPressOut={both(dip.onPressOut, onPressOut)}
      style={[...base, dip.pressed ? pressedStyle : null, dip.style]}
    >
      {children(dip.pressed)}
    </PressHost>
  );
}

export { TouchPressable };
