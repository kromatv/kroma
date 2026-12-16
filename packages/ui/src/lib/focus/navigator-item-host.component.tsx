import {
  NavigatorItem,
  type NavigatorItemProps,
  type NodeHandle,
} from '@kromatv/spatial-nav/react';
import type { ReactNode, Ref } from 'react';
import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import type { splitBoxLayers } from '../style/box-layers';
import { TV_HAS_POINTER } from '../press/control-platform';
import { GROUNDED, LIFTED } from './focus-lift';
import { radiusOf, useFocusTarget } from './focus-target';
import type { HoverEvent } from '../pointer/use-hover.hook';

/** What a navigator node needs to render a control, identical on every target. */
export interface NavigatorItemHostProps {
  entry: Ref<NodeHandle | null>;
  onSelect: () => void;
  onLongSelect: (() => void) | undefined;
  onKey?: NavigatorItemProps['onKey'];
  preferred?: boolean;
  onFocus: () => void;
  onBlur: () => void;
  painted: StyleProp<ViewStyle>[];
  layers: ReturnType<typeof splitBoxLayers> | null;
  viewProps: object;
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

type NavigatorStyle = NavigatorItemProps['style'];

/** The face lifts on the browser's single element; natively the lift rides the outer box. */
export const faceLift = (_focused: boolean): boolean => false;

/** A navigator node as two views: the outer box placed and lifted, the painted face inside. */
export function NavigatorItemHost({
  entry,
  renderFace,
  focused,
  layers,
  onBlur,
  onFocus,
  onLongSelect,
  onKey,
  onSelect,
  painted,
  pointer,
  preferred,
  viewProps,
}: Readonly<NavigatorItemHostProps>): ReactNode {
  const target = useFocusTarget(focused, radiusOf(painted), 'child');
  const hover = TV_HAS_POINTER
    ? { onPointerEnter: pointer.onHoverIn, onPointerLeave: pointer.onHoverOut }
    : null;
  return (
    <NavigatorItem
      ref={entry}
      onSelect={onSelect}
      onLongSelect={onLongSelect}
      onKey={onKey}
      preferred={preferred}
      onFocus={onFocus}
      onBlur={onBlur}
      style={StyleSheet.flatten([layers?.box, focused ? LIFTED : GROUNDED]) as NavigatorStyle}
      viewProps={
        {
          ...viewProps,
          ...target.hostProps,
          ...hover,
        } as NavigatorItemProps['viewProps']
      }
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
