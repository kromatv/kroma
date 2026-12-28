import { CANVAS, type Drawing, type Glyph, type IconDesign } from './icon-design';
import { short } from './markup';
import { monogram } from './monogram';

type Drawn = Pick<Drawing, 'body' | 'box'>;

/** What a glyph draws and the box it fills in its own plane. */
export function drawnGlyph(glyph: Glyph): Drawn {
  return glyph.kind === 'letters' ? monogram(glyph.text, glyph.weight) : glyph;
}

/** Where the glyph goes on the canvas, as an SVG `transform`. */
export function placed({ box, size, x, y, turn }: IconDesign & Pick<Drawing, 'box'>): string {
  const [left, top, width, height] = box;
  const scale = (size * CANVAS) / Math.max(width, height);
  const [centreX, centreY] = [left + width / 2, top + height / 2];
  const across = CANVAS / 2 + x - centreX * scale;
  const down = CANVAS / 2 + y - centreY * scale;
  const turned = turn === 0 ? [] : [`rotate(${[turn, centreX, centreY].map(short).join(' ')})`];
  return [`translate(${short(across)} ${short(down)})`, `scale(${short(scale)})`, ...turned].join(
    ' ',
  );
}

const STROKE_WIDTH = /stroke-width="([\d.]+)"/g;

/** How thick a drawing's lines are, or `null` when it has none or several
 *  thicknesses, which one number cannot set. */
export function strokeOf(glyph: Glyph): number | null {
  if (glyph.kind === 'letters') {
    return null;
  }
  const widths = new Set([...glyph.body.matchAll(STROKE_WIDTH)].map(([, width]) => width));
  const [only] = widths;
  return widths.size === 1 ? Number(only) : null;
}

/** The same drawing with lines `width` thick. */
export function withStroke(drawing: Drawing, width: number): Drawing {
  return {
    ...drawing,
    body: drawing.body.replaceAll(STROKE_WIDTH, `stroke-width="${short(width)}"`),
  };
}
