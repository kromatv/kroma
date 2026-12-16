const WINDOW_SHARE = 0.6;
const WIDE_FROM = 700;
const LANDSCAPE_MAX_W = 1080;
const UPRIGHT_MAX_W = 480;

const HEIGHT_PER_WIDTH = { landscape: 0.56, tall: 1.2, poster: 1.42 } as const;

type Shape = keyof typeof HEIGHT_PER_WIDTH;

/** The billboard's box: its row's width up to `maxWidth`, at `aspectRatio` until `maxHeight`. */
export interface BillboardFrame {
  maxWidth: number;
  aspectRatio: number;
  maxHeight: number;
  art: 'backdrop' | 'poster';
}

/** What the billboard's frame is chosen from. */
export interface BillboardRoom {
  page: number;
  windowHeight: number;
  hasBackdrop: boolean;
}

function shapeOf({ page, windowHeight, hasBackdrop }: Readonly<BillboardRoom>): Shape {
  if (page >= WIDE_FROM || page > windowHeight) {
    return 'landscape';
  }
  return hasBackdrop ? 'tall' : 'poster';
}

/** 16:9 up to 1080 on a wide page or a window on its side, else a card up to 480, under 3/5 of the window. */
export function billboardFrame(room: Readonly<BillboardRoom>): BillboardFrame {
  const shape = shapeOf(room);
  return {
    maxWidth: shape === 'landscape' ? LANDSCAPE_MAX_W : UPRIGHT_MAX_W,
    aspectRatio: 1 / HEIGHT_PER_WIDTH[shape],
    maxHeight: Math.round(room.windowHeight * WINDOW_SHARE),
    art: shape === 'poster' ? 'poster' : 'backdrop',
  };
}
