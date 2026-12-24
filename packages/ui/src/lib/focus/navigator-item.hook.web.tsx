import { NavigatorItem } from '@kromatv/spatial-nav/react';
import type { ReactElement } from 'react';
import type { NavigatorItemOptions } from './navigator-item.hook';

/** A navigator node as ONE element: its style array stays classes and the pointer reaches it directly. */
export function useNavigatorItem({
  node,
  painted,
  pointer,
  pressed,
  render,
  viewProps,
}: Readonly<NavigatorItemOptions>): ReactElement {
  return (
    <NavigatorItem
      {...node}
      style={painted}
      viewProps={{
        ...viewProps,
        onPointerEnter: pointer.onHoverIn,
        onPointerLeave: pointer.onHoverOut,
        onPointerDown: pointer.onPointerDown,
        onPointerUp: pointer.onPointerUp,
        onPointerCancel: pointer.onPointerUp,
      }}
    >
      {(state) => render(state.focused, pressed)}
    </NavigatorItem>
  );
}
