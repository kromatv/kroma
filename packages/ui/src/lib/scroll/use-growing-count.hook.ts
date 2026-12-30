// Not virtual on purpose: the navigator only finds what is mounted, and the D-pad would stop at
// the edge of the screen. Grows when the focus nears the end, as fast presses outrun a scroll
// offset.

import { startTransition, useState } from 'react';

interface GrowingCount {
  /** How many items to render right now. */
  count: number;
  /** True for the items near the end of what is rendered: give those a
   *  `onFocus={grow}` and the next chunk arrives before they run out. */
  isNearEnd: (index: number) => boolean;
  /** Render the next chunk. */
  grow: () => void;
  /** False once everything is rendered. While it is true, a `<ScrollEdge onNear={grow}>` after the
   *  last item brings the next chunk under a wheel or a finger. */
  hasMore: boolean;
}

/** How early the next chunk starts, as a share of the chunk: a grid of 120 looks ahead 30, a rail
 * of 8 looks ahead 2. */
const LOOKAHEAD = 0.25;

/** How many of `total` items to render: `first` of them, a `step` by default, then `step` more each
 * time the focus nears the last one. */
function useGrowingCount(total: number, step: number, first = step): GrowingCount {
  const [count, setCount] = useState(() => Math.min(first, total));

  const [seen, setSeen] = useState({ total, first });
  if (seen.total !== total || seen.first !== first) {
    setSeen({ total, first });
    setCount(Math.min(first, total));
  }

  const grow = () =>
    startTransition(() => setCount((c) => (c >= total ? c : Math.min(c + step, total))));

  const ahead = Math.max(2, Math.round(step * LOOKAHEAD));
  const isNearEnd = (index: number) => index >= count - ahead;

  return { count, isNearEnd, grow, hasMore: count < total };
}

export type { GrowingCount };
export { useGrowingCount };
