import { type Direction, Directions } from '@kromatv/spatial-nav';
import { useNavigator } from '@kromatv/spatial-nav/react';
import { type Ref, useImperativeHandle } from 'react';
import type { PanelHandle } from '#ui/components/organisms/player/lib/nav';
import { useFocusServices } from '#ui/lib/focus/focus-services-context';
import { sheetMovesRing } from '#ui/lib/player/sheet-moves-ring';
import type { RemoteKey } from '#ui/lib/keys/remote-keys';

const MOVES: Partial<Record<RemoteKey, Direction>> = {
  Up: Directions.UP,
  Down: Directions.DOWN,
  Left: Directions.LEFT,
  Right: Directions.RIGHT,
  Enter: Directions.ENTER,
};

export interface SheetKeysProps {
  handle: Ref<PanelHandle> | undefined;
  open: boolean;
  onClose: () => void;
}

export function SheetKeys({ handle, open, onClose }: Readonly<SheetKeysProps>) {
  const { enabled } = useFocusServices();
  const navigator = useNavigator();
  useImperativeHandle(handle, () => {
    const act = (key: RemoteKey) => {
      const move = MOVES[key];
      if (key === 'Back') {
        onClose();
      } else if (move && sheetMovesRing(enabled)) {
        navigator.handle(move);
      }
    };
    return {
      onKey: (key) => {
        if (open) {
          act(key);
        }
        return open;
      },
    };
  }, [open, onClose, navigator, enabled]);
  return null;
}
