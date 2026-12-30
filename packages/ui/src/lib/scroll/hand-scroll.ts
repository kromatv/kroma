import { WEB } from '#ui/lib/platform';
import { scrollersTurn } from '#ui/lib/pointer/wheel-host';
import type { ScrollAxis, ScrollExtent } from './use-scroll-extent.hook';

/** Tells a scroller a hand took from one that goes where the focus sent it. */
export interface HandScroll {
  /** The focus sends the scroller to `offset`. */
  send: (offset: number) => void;
  /** The scroller says where it is. */
  move: (extent: Readonly<ScrollExtent>) => void;
  /** Whether a hand moved it since the focus last did. */
  taken: () => boolean;
}

const ROUNDING_PX = 1;

export function createHandScroll(axis: ScrollAxis): HandScroll {
  const turns = WEB || scrollersTurn(axis);
  let aim = 0;
  let at = 0;
  let taken = false;
  return {
    send: (offset) => {
      aim = offset;
      taken = false;
    },
    move: ({ offset, viewport, content }) => {
      const strays = Math.abs(offset - aim) > Math.abs(at - aim) + ROUNDING_PX;
      // A content that got shorter pulls the scroller back to its end, and no hand did.
      const pulled = offset >= content - viewport - ROUNDING_PX;
      taken ||= turns && strays && !pulled;
      at = offset;
    },
    taken: () => taken,
  };
}
