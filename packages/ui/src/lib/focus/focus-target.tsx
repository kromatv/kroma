import type { ReactNode } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { FocusCard, HAS_FOCUS_CARD } from './focus-card.component';
import { useUnderPlatformChrome } from './focus-platform';
import { NATIVE_FOCUS, useNativeFocus } from './native-focus';

const OVERLAY = StyleSheet.absoluteFill;
const NO_PARALLAX = { enabled: false };
const PARALLAX = { enabled: true, shiftDistanceX: 2, shiftDistanceY: 2, tiltAngle: 0.05 };

/** Where a control's painted outline is: on a view inside it (`child`), or on the view itself (`host`). */
export type FocusFace = 'child' | 'host';

export interface FocusTarget {
  /** Spread on the control's own view: tvOS may focus it exactly while it is focused. Null where tvOS focus does not follow the app's, so the caller keeps its own. */
  hostProps: object | null;
  /** Rendered as the control's last child: the lift, tilt and light of the focus. */
  overlay: ReactNode;
  /** Whether the remote's Select reaches whoever owns this focus already, so the view must not answer it as a press of its own too. */
  remoteSelects: boolean;
}

/** The control's corner radius, read from its style. */
export function radiusOf(style: StyleProp<ViewStyle>): number {
  const radius = StyleSheet.flatten(style)?.borderRadius;
  return typeof radius === 'number' ? radius : 0;
}

/**
 * The one focus rule, for every control in the app however its focus is
 * decided (the navigator, or the player's own keys): the control shown as
 * focused is the view tvOS focuses, and on Apple TV it wears the focus card.
 * Under a platform chrome it wears the card alone: tvOS refuses a view its
 * chrome covers, and would take the focus back to the chrome's keyboard.
 * Everywhere else it changes nothing.
 */
export function useFocusTarget(focused: boolean, radius: number, face: FocusFace): FocusTarget {
  const native = useNativeFocus(focused);
  const asks = !useUnderPlatformChrome() && native;
  if (!NATIVE_FOCUS) {
    return { hostProps: null, overlay: null, remoteSelects: false };
  }
  return {
    hostProps: {
      isTVSelectable: asks,
      hasTVPreferredFocus: asks,
      tvParallaxProperties: HAS_FOCUS_CARD ? NO_PARALLAX : PARALLAX,
    },
    overlay: HAS_FOCUS_CARD ? (
      <FocusCard
        holdsFocus={native}
        radius={radius}
        face={face}
        style={OVERLAY}
        pointerEvents="none"
      />
    ) : null,
    remoteSelects: true,
  };
}

/**
 * The box a control whose focus is decided outside the navigator wears on Apple TV, the
 * same shape the navigator's own controls have: tvOS focuses this box and it carries the
 * card, while the painted face inside keeps its ring and its look. Elsewhere it renders
 * its children alone.
 */
export function FocusTargetHost({
  focused,
  radius,
  style,
  children,
}: Readonly<{
  focused: boolean;
  radius: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}>): ReactNode {
  const target = useFocusTarget(focused, radius, 'child');
  if (!target.hostProps) {
    return children;
  }
  return (
    <View style={style} collapsable={false} {...target.hostProps}>
      {children}
      {target.overlay}
    </View>
  );
}
