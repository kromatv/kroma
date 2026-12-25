import { NavigatorItemScope, useNavigatorItem } from '@kromatv/spatial-nav/react';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import type { ControlItemOptions } from './control-item.hook';

/** A navigator node as ONE element: its style array stays classes and the pointer reaches it directly. */
export function useControlItem({
  node,
  painted,
  pointer,
  pressed,
  render,
  viewProps,
}: Readonly<ControlItemOptions>): ReactElement {
  const item = useNavigatorItem({
    ...node,
    viewProps: {
      ...viewProps,
      onPointerEnter: pointer.onHoverIn,
      onPointerLeave: pointer.onHoverOut,
      onPointerDown: pointer.onPointerDown,
      onPointerUp: pointer.onPointerUp,
      onPointerCancel: pointer.onPointerUp,
    },
  });
  return (
    <NavigatorItemScope value={item.id}>
      <View {...item.view} style={painted}>
        {render(item.state.focused, pressed)}
      </View>
    </NavigatorItemScope>
  );
}
