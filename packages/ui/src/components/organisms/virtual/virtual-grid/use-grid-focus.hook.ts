import type { NodeHandle } from '@kromatv/spatial-nav/react';
import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useRowRequest } from './use-row-request.hook';
import type { VirtualGridProps } from './virtual-grid-props';

interface GridFocusOptions extends Pick<
  VirtualGridProps<unknown>,
  'initialIndex' | 'onEndReached' | 'ref'
> {
  count: number;
}

export interface GridFocus {
  focusedRow: number;
  focusRow: (row: number) => void;
  /** Says a row took the focus, whoever moved it there. */
  onRing: (row: number) => void;
  onNode: (row: number, node: NodeHandle | null) => void;
}

// So the next page is there by the time a held D-pad reaches it.
const END_THRESHOLD = 3;

export function useGridFocus(options: GridFocusOptions): GridFocus {
  const { count, initialIndex, onEndReached, ref } = options;
  const [focusedRow, setFocusedRow] = useState(0);
  useImperativeHandle(ref, () => ({ toStart: () => setFocusedRow(0) }), []);
  const { ask, answer, onNode } = useRowRequest();

  const focusRow = useStableCallback((row: number) => {
    const target = Math.min(Math.max(row, 0), Math.max(count - 1, 0));
    ask(target);
    setFocusedRow(target);
  });

  // Where the grid opens, once: following the prop would pull the focus from under the D-pad.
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

  const onRing = (row: number) => {
    answer(row);
    setFocusedRow(row);
  };

  return { focusedRow, focusRow, onRing, onNode };
}
