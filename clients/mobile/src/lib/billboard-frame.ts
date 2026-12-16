const WINDOW_SHARE = 0.6;
const LANDSCAPE_MAX_W = 1080;
const UPRIGHT_MAX_W = 480;

const RATIOS = { landscape: 0.56, tall: 1.2, poster: 1.42 } as const;

type Shape = keyof typeof RATIOS;

export interface BillboardFrame {
  width: number;
  height: number;
  art: 'backdrop' | 'poster';
}

export interface BillboardRoom {
  room: number;
  page: number;
  windowHeight: number;
  wide: boolean;
  hasBackdrop: boolean;
}

function shapeOf({ page, windowHeight, wide, hasBackdrop }: Readonly<BillboardRoom>): Shape {
  if (wide || page > windowHeight) {
    return 'landscape';
  }
  return hasBackdrop ? 'tall' : 'poster';
}

/** The home billboard's frame: 16:9 up to 1080 across in a wide or landscape
 *  window; on an upright phone a tall card up to 480 across, cut from the
 *  backdrop where the title has one and its poster otherwise. Never taller than
 *  three fifths of the window. */
export function billboardFrame(at: Readonly<BillboardRoom>): BillboardFrame {
  const shape = shapeOf(at);
  const width = Math.min(at.room, shape === 'landscape' ? LANDSCAPE_MAX_W : UPRIGHT_MAX_W);
  const height = Math.min(
    Math.round(width * RATIOS[shape]),
    Math.round(at.windowHeight * WINDOW_SHARE),
  );
  return { width, height, art: shape === 'poster' ? 'poster' : 'backdrop' };
}
