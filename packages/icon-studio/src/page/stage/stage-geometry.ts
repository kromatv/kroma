import { drawnGlyph } from '../../design/glyph';
import { CANVAS, type IconDesign } from '../../design/icon-design';

export interface Point {
  x: number;
  y: number;
}

type Placed = Pick<IconDesign, 'x' | 'y'>;

const PULL = 10;
const STRAIGHT = 45;
const TURN_PULL = 4;
const SMALLEST = 0.05;
const LARGEST = 1.5;

const pulled = (value: number) => (Math.abs(value) < PULL ? 0 : Math.round(value));

/** Where a glyph dragged by `by` lands: it holds on to the middle of the icon. */
export function moved(from: Placed, by: Point): Placed {
  return { x: pulled(from.x + by.x), y: pulled(from.y + by.y) };
}

/** The glyph's own box on the canvas, before it is turned. */
export function frameOf({ glyph, size, x, y }: IconDesign) {
  const [, , wide, tall] = drawnGlyph(glyph).box;
  const scale = (size * CANVAS) / Math.max(wide, tall);
  const [width, height] = [wide * scale, tall * scale];
  return {
    left: CANVAS / 2 + x - width / 2,
    top: CANVAS / 2 + y - height / 2,
    width,
    height,
  };
}

const rounded = (value: number, step: number) => Math.round(value / step) * step;

const plus = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });

/** The size of a glyph whose handle, `handle` away from its centre, was dragged
 *  by `by`. */
export function resized(size: number, handle: Point, by: Point): number {
  const to = plus(handle, by);
  const next = (size * Math.hypot(to.x, to.y)) / Math.hypot(handle.x, handle.y);
  return Math.min(LARGEST, Math.max(SMALLEST, Number(next.toFixed(3))));
}

const degreesOf = ({ x, y }: Point) => (Math.atan2(y, x) * 180) / Math.PI;

/** The turn of a glyph whose handle, `handle` away from its centre, was dragged
 *  by `by`. It holds on to every eighth of a turn. */
export function turned(turn: number, handle: Point, by: Point): number {
  const raw = turn + degreesOf(plus(handle, by)) - degreesOf(handle);
  const next = ((((raw + 180) % 360) + 360) % 360) - 180;
  const straight = rounded(next, STRAIGHT);
  return Math.abs(next - straight) < TURN_PULL ? straight + 0 : Math.round(next);
}

/** `point`, turned by `degrees` around the centre it is measured from. */
export function around(point: Point, degrees: number): Point {
  const radians = (degrees * Math.PI) / 180;
  const [sin, cos] = [Math.sin(radians), Math.cos(radians)];
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos };
}
