import type { AnchorRect } from '#ui/lib/popup/anchor';

/** How far a box stands from its own place, and how much smaller it is drawn. */
export interface Flight {
  x: number;
  y: number;
  scale: number;
}

export const LANDED: Flight = { x: 0, y: 0, scale: 1 };

/** What puts a box measured at `home`, laid out `width` wide, over the box measured at `source`:
 *  whole inside it, at the top of one that is taller. */
export function flightOver(source: AnchorRect, home: AnchorRect, width: number): Flight {
  const drawn = home.width / width;
  const scale = Math.min(source.width / home.width, source.height / home.height);
  const centre = source.top + Math.min(source.height, home.height * scale) / 2;
  return {
    x: (source.left + source.width / 2 - home.left - home.width / 2) / drawn,
    y: (centre - home.top - home.height / 2) / drawn,
    scale,
  };
}
