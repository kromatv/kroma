import type { NodeHandle } from '@kromatv/spatial-nav/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useRowRequest } from './use-row-request.hook';
import type { VirtualGridProps } from './virtual-grid-props';

interface GridFocusOptions extends Pick<
  VirtualGridProps<unknown>,
  'initialIndex' | 'onEndReached'
> {
  /** Rows in the list, header included. */
  count: number;
}

export interface GridFocus {
  focusedRow: number;
  focusRow: (row: number) => void;
  /** Says a row took the focus, whoever moved it there. */
  onRing: (row: number) => void;
  onNode: (row: number, node: NodeHandle | null) => void;
}

// Rows left before the grid asks for more. Enough that the next page is in
// hand by the time a held D-pad reaches it.
const END_THRESHOLD = 3;

export function useGridFocus({ count, initialIndex, onEndReached }: GridFocusOptions): GridFocus {
  const [focusedRow, setFocusedRow] = useState(0);
  const { ask, answer, onNode } = useRowRequest();

  const focusRow = useStableCallback((row: number) => {
    const target = Math.min(Math.max(row, 0), Math.max(count - 1, 0));
    ask(target);
    setFocusedRow(target);
  });

  // Where the grid OPENS, once: following the prop would yank focus back out
  // from under the D-pad.
  const opened = useRef(false);
  useEffect(() => {
    if (!opened.current && initialIndex !== undefined) {
      focusRow(initialIndex);
    }
    opened.current = true;
  }, [initialIndex, focusRow]);

  useEffect(() => {
    if (count > 1 && focusedRow >= count - 1 - END_THRESHOLD) {
      onEndReached?.();
    }
  }, [focusedRow, count, onEndReached]);

  const onRing = useCallback(
    (row: number) => {
      answer(row);
      setFocusedRow(row);
    },
    [answer],
  );

  return { focusedRow, focusRow, onRing, onNode };
}
