import { type Ref, useCallback, useContext, useEffect, useRef } from 'react';
import type { View } from 'react-native';
import { PageScrollContext } from '#ui/lib/scroll/reveal-contexts';
import { setRef } from '#ui/lib/parts/slot.component';

/**
 * The anchor of a row that marks the page being shown: each time `current`
 * turns true the scroller around it brings the row into view, by no more than
 * showing it whole takes, so a page opened from a link finds its row on
 * screen. `ref` still receives the view.
 */
export function useShownWhileCurrent({
  current = false,
  ref,
}: Readonly<{ current?: boolean; ref?: Ref<View> }>): (view: View | null) => void {
  const reveal = useContext(PageScrollContext);
  const self = useRef<View>(null);
  useEffect(() => {
    if (current) {
      reveal?.(self);
    }
  }, [current, reveal]);
  return useCallback(
    (view: View | null) => {
      self.current = view;
      setRef(ref, view);
    },
    [ref],
  );
}
