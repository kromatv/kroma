import { type Ref, useCallback, useImperativeHandle, useRef, useState } from 'react';
import type { PanelHandle } from '#ui/components/organisms/player/lib/nav';
import type { View } from './entries';

interface PanelViewOptions {
  initialView: View;
  onClose: () => void;
  ref?: Ref<PanelHandle>;
}

/** Which view the panel is on. Back steps up one at a time: inside the sub-view
 * first (`subRef`), then to the menu, then out. */
export function usePanelView({ initialView, onClose, ref }: PanelViewOptions) {
  const [view, setView] = useState(initialView);
  const subRef = useRef<PanelHandle>(null);
  const backToMenu = useCallback(() => setView('menu'), []);

  useImperativeHandle(
    ref,
    () => ({
      onKey: (key) => {
        if (key !== 'Back') {
          return false;
        }
        if (subRef.current?.onKey(key)) {
          return true;
        }
        if (view === 'menu') {
          onClose();
        } else {
          backToMenu();
        }
        return true;
      },
    }),
    [view, onClose, backToMenu],
  );

  return { view, open: setView, backToMenu, subRef };
}
