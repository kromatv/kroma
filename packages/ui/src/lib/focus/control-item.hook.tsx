import {
  type NavigatorItemOptions,
  NavigatorItemScope,
  useNavigatorItem,
} from '@kromatv/spatial-nav/react';
import type { ReactElement, ReactNode } from 'react';
import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import { NativeView } from '#ui/lib/host/native-host';
import type { splitBoxLayers } from '../style/box-layers';
import { TV_HAS_POINTER } from '../press/control-platform';
import { GROUNDED, LIFTED } from './focus-lift';
import { radiusOf, useFocusTarget } from './focus-target';
import type { HoverEvent } from '../pointer/use-hover.hook';

/** What a navigator node needs to render a control, identical on every target. */
export interface ControlItemOptions {
  /** What the navigator asks of the control and tells it. */
  node: Omit<NavigatorItemOptions, 'viewProps'>;
  painted: StyleProp<ViewStyle>[];
  layers: ReturnType<typeof splitBoxLayers> | null;
  viewProps: NavigatorItemOptions['viewProps'];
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
export function useControlItem({
  node,
  renderFace,
  focused,
  layers,
  painted,
  pointer,
  viewProps,
}: Readonly<ControlItemOptions>): ReactElement {
  const target = useFocusTarget(focused, radiusOf(painted), 'child');
  const hover = TV_HAS_POINTER
    ? { onPointerEnter: pointer.onHoverIn, onPointerLeave: pointer.onHoverOut }
    : null;
  const item = useNavigatorItem({
    ...node,
    viewProps: { ...viewProps, ...target.hostProps, ...hover },
  });
  return (
    <NavigatorItemScope value={item.id}>
      <NativeView
        {...item.view}
        style={StyleSheet.flatten([layers?.box, focused ? LIFTED : GROUNDED])}
      >
        {renderFace(item.state.focused, painted)}
        {target.overlay}
      </NativeView>
    </NavigatorItemScope>
  );
}
