import type { NodeHandle } from '@kromatv/spatial-nav/react';
import { useEffect, useRef, useState } from 'react';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useRowRequest } from './use-row-request.hook';
import type { VirtualGridProps } from './virtual-grid-props';

interface GridFocusOptions extends Pick<VirtualGridProps<unknown>, 'initialIndex'> {
  count: number;
}

export interface GridFocus {
  focusedRow: number;
  focusRow: (row: number) => void;
  /** Places the strip by a row, and leaves the focus where it is. */
  placeRow: (row: number) => void;
  /** Says a row took the focus, whoever moved it there. */
  onRing: (row: number) => void;
  onNode: (row: number, node: NodeHandle | null) => void;
}

export function useGridFocus(options: GridFocusOptions): GridFocus {
  const { count, initialIndex } = options;
  const [focusedRow, setFocusedRow] = useState(0);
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

  const onRing = (row: number) => {
    answer(row);
    setFocusedRow(row);
  };

  return { focusedRow, focusRow, placeRow: setFocusedRow, onRing, onNode };
}
