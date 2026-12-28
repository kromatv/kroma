import type { Ground, Stop } from './icon-design';
import { element } from './markup';

const PAINT = 'kroma-ground';

/** How far a radial ground reaches to cover the corners from the centre. */
export const TO_THE_CORNERS = 0.71;

export interface Vector {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** The two ends of a linear ground, across a square of side 1. */
export function vectorOf(angle: number): Vector {
  const radians = (angle * Math.PI) / 180;
  const [x, y] = [Math.sin(radians) / 2, -Math.cos(radians) / 2];
  return { x1: 0.5 - x, y1: 0.5 - y, x2: 0.5 + x, y2: 0.5 + y };
}

/** The angle a linear ground was drawn at, from its two ends. */
export function angleOf({ x1, y1, x2, y2 }: Vector): number {
  const degrees = (Math.atan2(x2 - x1, y1 - y2) * 180) / Math.PI;
  return Math.round(degrees + 360) % 360;
}

export const inOrder = (stops: readonly Stop[]): Stop[] => [...stops].sort((a, b) => a.at - b.at);

const drawnStops = (stops: readonly Stop[]) =>
  inOrder(stops)
    .map(({ ink, at }) => element('stop', { offset: at, 'stop-color': ink }))
    .join('');

const gradientOf = (ground: Exclude<Ground, { kind: 'plain' }>) =>
  ground.kind === 'linear'
    ? element('linearGradient', { id: PAINT, ...vectorOf(ground.angle) }, drawnStops(ground.stops))
    : element(
        'radialGradient',
        { id: PAINT, cx: ground.x, cy: ground.y, r: ground.reach },
        drawnStops(ground.stops),
      );

/** What paints a ground: the gradient it defines, if any, and the `fill` that
 *  uses it. */
export const groundPaint = (ground: Ground): { defs: string; fill: string } =>
  ground.kind === 'plain'
    ? { defs: '', fill: ground.ink }
    : { defs: gradientOf(ground), fill: `url(#${PAINT})` };

/** The colours of a ground, first to last. */
export const inksOf = (ground: Ground): string[] =>
  ground.kind === 'plain' ? [ground.ink] : inOrder(ground.stops).map(({ ink }) => ink);
