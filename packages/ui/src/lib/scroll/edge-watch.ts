import { createContext } from 'react';
import type { Anchor } from './reveal-contexts';
import type { ScrollAxis, ScrollExtent } from './use-scroll-extent.hook';

/** Calls `onNear` when a hand scrolls close to `edge`, and again each time the edge has moved on.
 *  Answers what stops it. */
export type WatchEdge = (edge: Anchor, onNear: () => void) => () => void;

/** The scrollers around, by the way they go. */
export const EdgeWatchContext = createContext<Partial<Record<ScrollAxis, WatchEdge>>>({});

/** Where `edge` stands in the content, in px along the scroller. */
type Place = (edge: Anchor, placed: (at: number) => void) => void;

// In viewports: a wheel covers as much before the next items are drawn.
const AHEAD = 0.5;

export function createEdgeWatch() {
  const edges = new Map<Anchor, () => void>();
  const answered = new Map<Anchor, number>();

  const watch: WatchEdge = (edge, onNear) => {
    edges.set(edge, onNear);
    return () => {
      edges.delete(edge);
      answered.delete(edge);
    };
  };

  const check = ({ offset, viewport }: Readonly<ScrollExtent>, place: Place) => {
    const near = offset + viewport * (1 + AHEAD);
    edges.forEach((onNear, edge) =>
      place(edge, (at) => {
        if (at <= near && at !== answered.get(edge)) {
          answered.set(edge, at);
          onNear();
        }
      }),
    );
  };

  return { watch, check };
}
