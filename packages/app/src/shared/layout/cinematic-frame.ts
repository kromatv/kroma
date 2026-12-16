const HEIGHT_PER_WIDTH = 0.58;
const MIN_HEIGHT = 420;
const MAX_HEIGHT = 680;
const HEADROOM_PER_WIDTH = 0.09;
const MIN_HEADROOM = 72;
const MAX_HEADROOM = 120;

/** What the cinematic hero's box is chosen from: the page's width, and the padding the page keeps around its content. */
export interface CinematicRoom {
  pageWidth: number;
  side: number;
  top: number;
}

/** The cinematic hero's box: pulled over the page's own padding, its copy set back in by the same. */
export interface CinematicFrame {
  marginHorizontal: number;
  marginTop: number;
  paddingHorizontal: number;
  paddingTop: number;
  minHeight: number;
}

const within = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, Math.round(value)));

/** Runs to the page's edges and top, at least 58% of its width tall, from 420 to 680. */
export function cinematicFrame({ pageWidth, side, top }: Readonly<CinematicRoom>): CinematicFrame {
  return {
    marginHorizontal: -side,
    marginTop: -top,
    paddingHorizontal: side,
    paddingTop: within(pageWidth * HEADROOM_PER_WIDTH, MIN_HEADROOM, MAX_HEADROOM),
    minHeight: within(pageWidth * HEIGHT_PER_WIDTH, MIN_HEIGHT, MAX_HEIGHT),
  };
}
