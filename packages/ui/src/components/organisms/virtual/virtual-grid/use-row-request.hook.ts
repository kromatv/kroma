import type { NodeHandle } from '@kromatv/spatial-nav/react';
import { useCallback, useEffect, useReducer, useRef } from 'react';

interface RowRequest {
  ask: (row: number) => void;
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

  // Runs after every commit until the row reports the ring: a row registers, unregisters and
  // registers again as the window settles, so asking once is not enough.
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

  const ask = (row: number) => {
    wanted.current = row;
  };
  const answer = (row: number) => {
    ringed.current = row;
    if (row === wanted.current) {
      redraw();
    }
  };

  return { ask, answer, onNode };
}
