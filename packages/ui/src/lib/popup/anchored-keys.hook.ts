// The roving highlight an anchored panel runs on: which row is active, and
// keeping that row in sight.

import { type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
} from 'react-native';
import {
  findTyped,
  LIST_KEYS,
  type ListKeysAt,
  moveActive,
  type Typed,
  typedWith,
} from './list-keys';

export type { ListKeysAt };

export interface PanelKeyEvent {
  nativeEvent: { key: string };
  preventDefault: () => void;
  stopPropagation?: () => void;
}

/**
 * The roving-highlight keyboard of the aria-activedescendant pattern: arrows
 * move (skipping disabled rows), Home/End jump, Enter/Space pick, printable
 * keys type ahead, Esc/Tab close - with the Escape keyup swallowed so a
 * <Dialog> under the panel does not close with it.
 */
export function useListKeys(at: ListKeysAt): {
  move: (from: number, delta: -1 | 1) => void;
  onKeyDown: (event: PanelKeyEvent) => void;
} {
  const typed = useRef<Typed>({ buffer: '', last: 0 });
  const live = useRef(at);
  useLayoutEffect(() => {
    live.current = at;
  });

  const move = useCallback(
    (from: number, delta: -1 | 1) => moveActive(live.current, from, delta),
    [],
  );

  const onKeyDown = useCallback((event: PanelKeyEvent) => {
    const { key } = event.nativeEvent;
    const act = LIST_KEYS.get(key);
    if (!act && key.length !== 1) {
      return;
    }
    event.preventDefault();
    event.stopPropagation?.();
    if (act) {
      act(live.current);
      return;
    }
    if (live.current.labelAt) {
      typed.current = typedWith(typed.current, key);
      findTyped(live.current, typed.current.buffer);
    }
  }, []);

  return { move, onKeyDown };
}

export interface PanelScroll {
  ref: RefObject<ScrollView | null>;
  onLayout: (event: LayoutChangeEvent) => void;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
}

interface RowBox {
  y: number;
  height: number;
}

function scrollFor(row: RowBox, offset: number, viewHeight: number): number | null {
  if (row.y < offset) {
    return row.y;
  }
  if (row.y + row.height > offset + viewHeight) {
    return row.y + row.height - viewHeight;
  }
  return null;
}

function usePanelScroll() {
  const ref = useRef<ScrollView>(null);
  const offset = useRef(0);
  const viewHeight = useRef(0);
  const scroll = useMemo<PanelScroll>(
    () => ({
      ref,
      onLayout: (event) => {
        viewHeight.current = event.nativeEvent.layout.height;
      },
      onScroll: (event) => {
        offset.current = event.nativeEvent.contentOffset.y;
      },
    }),
    [],
  );
  const show = useCallback((row: RowBox | undefined) => {
    const y =
      row && viewHeight.current > 0 ? scrollFor(row, offset.current, viewHeight.current) : null;
    if (y !== null) {
      offset.current = y;
      ref.current?.scrollTo({ y, animated: false });
    }
  }, []);
  return { scroll, show };
}

/**
 * Keeps the active row in sight as the keyboard walks a scrolling panel. Rows
 * report their own box through `onRowLayout`; `scroll` goes on <AnchoredPopup>.
 */
export function useRowInView(active: number): {
  scroll: PanelScroll;
  onRowLayout: (index: number, y: number, height: number) => void;
} {
  const { scroll, show } = usePanelScroll();
  const rows = useRef(new Map<number, RowBox>());

  const onRowLayout = useCallback((index: number, y: number, height: number) => {
    rows.current.set(index, { y, height });
  }, []);

  useEffect(() => show(rows.current.get(active)), [active, show]);

  return { scroll, onRowLayout };
}
