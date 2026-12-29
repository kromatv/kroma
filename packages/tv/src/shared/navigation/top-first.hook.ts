import { useFlag } from '@kromatv/core/react';
import type { FocusNavHandlers, GridHandle, NodeHandle } from '@kromatv/ui/kit';
import { type RefObject, useContext, useRef, useState } from 'react';
import { useNav } from './router';
import { isSection } from './screen-moves';
import { PageCtx, TopBarCtx } from './focus-places';

/** What stands for the start of a page: its first row, or its grid. */
type PageStart = NodeHandle | GridHandle;

interface TopFirst<T extends PageStart> {
  start: RefObject<T | null>;
  onScrolledChange: (scrolled: boolean) => void;
  onBack: FocusNavHandlers['onBack'];
}

function bringBack(start: PageStart | null) {
  if (start && 'toStart' in start) {
    start.toStart();
  } else {
    start?.focus();
  }
}

/** Back on a section of the top bar: from far down the page it goes up first, with the focus on
 *  the section in the bar, and only from there does it leave. */
export function useTopFirst<T extends PageStart>(onBack: FocusNavHandlers['onBack']): TopFirst<T> {
  const start = useRef<T>(null);
  const bar = useContext(TopBarCtx);
  const page = useContext(PageCtx);
  const [scrolled, setScrolled] = useState(false);
  const section = isSection(useNav().route);
  const climbs = useFlag('newTv') && section && scrolled;
  const climb = () => {
    bringBack(start.current);
    bar.current?.focus();
    page.current?.forget();
  };
  return { start, onScrolledChange: setScrolled, onBack: climbs ? climb : onBack };
}
