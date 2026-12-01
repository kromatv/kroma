import type { AmbientRect } from './frame';

/** Which side of the picture a zone sits on. */
export type AmbientEdge = 'top' | 'bottom' | 'left' | 'right';

/** One area of the picture a light takes its colour from, in fractions of the picture. */
export interface AmbientZone {
  edge: AmbientEdge;
  rect: AmbientRect;
}

/** How many zones run along the top and bottom (`across`) and down each side
 *  (`down`), and how deep into the picture each reaches. */
export interface EdgeLayout {
  across: number;
  down: number;
  depth: number;
}

function along(edge: AmbientEdge, count: number, depth: number): AmbientZone[] {
  const span = 1 / count;
  return Array.from({ length: count }, (_, i) => {
    const at = i * span;
    switch (edge) {
      case 'top':
        return { edge, rect: { x: at, y: 0, w: span, h: depth } };
      case 'bottom':
        return { edge, rect: { x: at, y: 1 - depth, w: span, h: depth } };
      case 'left':
        return { edge, rect: { x: 0, y: at, w: depth, h: span } };
      default:
        return { edge, rect: { x: 1 - depth, y: at, w: depth, h: span } };
    }
  });
}

/**
 * Zones along the picture's four edges, the way a television with lights behind
 * it divides its picture: the top and the bottom left to right, then the left and
 * the right top to bottom.
 */
export function edgeZones(layout: EdgeLayout): AmbientZone[] {
  return [
    ...along('top', layout.across, layout.depth),
    ...along('bottom', layout.across, layout.depth),
    ...along('left', layout.down, layout.depth),
    ...along('right', layout.down, layout.depth),
  ];
}
