import type { Direction, Orientation } from '@kromatv/spatial-nav';
import type { ReactNode, Ref } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { useNavigatorHost } from './navigator-context';
import { NavigatorNode } from './navigator-node.component';
import type { NodeHandle } from './spatial-node.component';

interface NavigatorViewProps {
  children: ReactNode;
  direction: Orientation;
  alignInGrid?: boolean;
  /** The row is laid out right to left, so Left walks forward through it. */
  rightToLeft?: boolean;
  /** Answers a press while the focus is inside this view, before the navigator moves; true keeps it. */
  onKey?: (direction: Direction) => boolean;
  style?: StyleProp<ViewStyle>;
  ref?: Ref<NodeHandle>;
}

/**
 * A `<NavigatorNode>` that is also the box its children are laid out in: the
 * axis the navigator walks and the axis the row is drawn on are one prop.
 */
function NavigatorView({
  children,
  direction,
  alignInGrid = false,
  rightToLeft = false,
  onKey,
  style,
  ref,
}: Readonly<NavigatorViewProps>) {
  const host = useNavigatorHost();
  const box = (
    <View style={[style, direction === 'horizontal' ? axis.row : axis.column]}>{children}</View>
  );
  if (!host) {
    return box;
  }
  return (
    <NavigatorNode
      orientation={direction}
      alignInGrid={alignInGrid}
      rightToLeft={rightToLeft}
      onKey={onKey}
      ref={ref}
    >
      {box}
    </NavigatorNode>
  );
}

const axis = StyleSheet.create({
  row: { flexDirection: 'row' },
  column: { flexDirection: 'column' },
});

export type { NavigatorViewProps };
export { NavigatorView };
