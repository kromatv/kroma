import { NavigatorItem, type NavigatorItemProps } from '@kromatv/spatial-nav/react';
import type { ReactElement, ReactNode } from 'react';
import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import type { splitBoxLayers } from '../style/box-layers';
import { TV_HAS_POINTER } from '../press/control-platform';
import { GROUNDED, LIFTED } from './focus-lift';
import { radiusOf, useFocusTarget } from './focus-target';
import type { HoverEvent } from '../pointer/use-hover.hook';

/** What a navigator node needs to render a control, identical on every target. */
export interface NavigatorItemOptions {
  /** What the navigator asks of the control and tells it. */
  node: Omit<NavigatorItemProps, 'children' | 'style' | 'viewProps'>;
  painted: StyleProp<ViewStyle>[];
  layers: ReturnType<typeof splitBoxLayers> | null;
  viewProps: NavigatorItemProps['viewProps'];
  pointer: {
    onHoverIn: (event?: HoverEvent) => void;
    onHoverOut: (event?: HoverEvent) => void;
    onPointerDown: () => void;
    onPointerUp: () => void;
  };
  focused: boolean;
  pressed: boolean;
  render: (focused: boolean, pressed: boolean) => ReactNode;
  renderFace: (focused: boolean, painted: StyleProp<ViewStyle>[]) => ReactNode;
}

/** A navigator node as two views: the outer box placed and lifted, the painted face inside. */
export function useNavigatorItem({
  node,
  renderFace,
  focused,
  layers,
  painted,
  pointer,
  viewProps,
}: Readonly<NavigatorItemOptions>): ReactElement {
  const target = useFocusTarget(focused, radiusOf(painted), 'child');
  const hover = TV_HAS_POINTER
    ? { onPointerEnter: pointer.onHoverIn, onPointerLeave: pointer.onHoverOut }
    : null;
  return (
    <NavigatorItem
      {...node}
      style={StyleSheet.flatten([layers?.box, focused ? LIFTED : GROUNDED])}
      viewProps={{ ...viewProps, ...target.hostProps, ...hover }}
    >
      {(state) => (
        <>
          {renderFace(state.focused, painted)}
          {target.overlay}
        </>
      )}
    </NavigatorItem>
  );
}
