import { HOLD_MS } from '@kromatv/spatial-nav';
import { useEffect, useRef } from 'react';
import type { PointerEvent } from 'react-native';

interface PointerHold {
  down: (event: PointerEvent) => void;
  end: () => void;
  tookClick: () => boolean;
}

interface Held {
  timer?: ReturnType<typeof setTimeout>;
  took: boolean;
  onLongSelect?: () => void;
}

/** A pointer held on an item for {@link HOLD_MS} long-selects it, and the click
 *  its release produces is the hold's, not a select. */
function usePointerHold(onLongSelect: (() => void) | undefined): PointerHold {
  const held = useRef<Held>({ took: false });
  useEffect(() => {
    held.current.onLongSelect = onLongSelect;
  });
  useEffect(() => {
    const { current } = held;
    return () => clearTimeout(current.timer);
  }, []);

  const end = () => clearTimeout(held.current.timer);
  return {
    down: (event) => {
      end();
      const { current } = held;
      current.took = false;
      if (event.nativeEvent.button !== 0) {
        return;
      }
      current.timer = setTimeout(() => {
        current.took = true;
        current.onLongSelect?.();
      }, HOLD_MS);
    },
    end,
    tookClick: () => {
      const { took } = held.current;
      held.current.took = false;
      return took;
    },
  };
}

export type { PointerHold };
export { usePointerHold };
