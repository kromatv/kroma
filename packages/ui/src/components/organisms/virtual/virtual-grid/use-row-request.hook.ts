import type { NodeHandle } from '@kromatv/spatial-nav/react';
import { useCallback, useEffect, useReducer, useRef } from 'react';

interface RowRequest {
  /** Puts the focus on a row, now or once the row exists. */
  ask: (row: number) => void;
  /** Says which row holds the ring. */
  answer: (row: number) => void;
  onNode: (row: number, node: NodeHandle | null) => void;
}

function useRowNodes() {
  const nodes = useRef(new Map<number, NodeHandle>());
  const onNode = useCallback((row: number, node: NodeHandle | null) => {
    if (node) {
      nodes.current.set(row, node);
    } else {
      nodes.current.delete(row);
    }
  }, []);
  return { nodes, onNode };
}

export function useRowRequest(): RowRequest {
  const { nodes, onNode } = useRowNodes();
  const wanted = useRef<number | null>(null);
  const ringed = useRef<number | null>(null);
  const [, redraw] = useReducer(() => ({}), {});

  // A row asked for before it exists: the window has to render it first, so
  // this runs after every commit until the row REPORTS the ring. Asking once is
  // not enough - a row registers, unregisters and registers again as the window
  // settles, and the navigator hands the focus to a neighbour each time the row
  // holding it leaves the tree. The header registers under row 0 like any other,
  // so a request can always name something that will answer it.
  useEffect(() => {
    const row = wanted.current;
    if (row === null) {
      return;
    }
    if (ringed.current === row) {
      wanted.current = null;
      return;
    }
    nodes.current.get(row)?.focus();
  });

  const ask = useCallback((row: number) => {
    wanted.current = row;
  }, []);
  const answer = useCallback((row: number) => {
    ringed.current = row;
    if (row === wanted.current) {
      redraw();
    }
  }, []);

  return { ask, answer, onNode };
}
