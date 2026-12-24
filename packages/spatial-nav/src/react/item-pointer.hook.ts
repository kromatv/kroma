import { Platform, type PointerEvent } from 'react-native';
import { useNodeHost } from './navigator-context';
import { usePointerDevice } from './pointer-device';
import { type PointerHold, usePointerHold } from './pointer-hold.hook';

const WEB = Platform.OS === 'web';

interface PointerProps {
  onMouseEnter?: () => void;
  onClick?: () => void;
  onPointerDown?: (event: PointerEvent) => void;
  onPointerUp?: (event: PointerEvent) => void;
  onPointerCancel?: (event: PointerEvent) => void;
  onPointerLeave?: (event: PointerEvent) => void;
}

interface ItemActions {
  onSelect: (() => void) | undefined;
  onLongSelect: (() => void) | undefined;
}

function holdHandlers(hold: PointerHold, own: PointerProps): PointerProps {
  const ended =
    (handler: ((event: PointerEvent) => void) | undefined) =>
    (event: PointerEvent): void => {
      handler?.(event);
      hold.end();
    };
  return {
    onPointerDown: (event) => {
      own.onPointerDown?.(event);
      hold.down(event);
    },
    onPointerUp: ended(own.onPointerUp),
    onPointerCancel: ended(own.onPointerCancel),
    onPointerLeave: ended(own.onPointerLeave),
  };
}

/** What a mouse does to the item it is over, after the item's `own` handlers.
 *  Null where the platform has no pointer to answer. */
function useItemPointer(own: PointerProps, actions: ItemActions): PointerProps | null {
  const { onSelect, onLongSelect } = actions;
  const { host, parentId: id } = useNodeHost();
  const device = usePointerDevice();
  const hold = usePointerHold(
    onLongSelect &&
      (() => {
        host.requestFocus(id);
        onLongSelect();
      }),
  );

  if (!WEB) {
    return null;
  }
  return {
    onMouseEnter: () => {
      own.onMouseEnter?.();
      if (device.current === 'pointer') {
        host.requestFocus(id);
      }
    },
    onClick: () => {
      if (!hold.tookClick()) {
        onSelect?.();
      }
    },
    ...(onLongSelect ? holdHandlers(hold, own) : null),
  };
}

export type { ItemActions, PointerProps };
export { useItemPointer };
