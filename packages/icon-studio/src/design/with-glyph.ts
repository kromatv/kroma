import { strokeOf, withStroke } from './glyph';
import { CANVAS, FIRST_DESIGN, type Glyph, type IconDesign } from './icon-design';

const wasTheWholePicture = ({ glyph }: IconDesign) =>
  glyph.kind === 'drawing' && Math.max(glyph.box[2], glyph.box[3]) >= CANVAS;

function asThick(glyph: Glyph, before: Glyph): Glyph {
  if (glyph.kind === 'letters' || before.kind === 'letters') {
    return glyph;
  }
  const width = strokeOf(before);
  const samePlane = glyph.box[2] === before.box[2];
  return width !== null && samePlane && strokeOf(glyph) !== null ? withStroke(glyph, width) : glyph;
}

/** The design with another glyph, where the last one was and with lines as
 *  thick. After a drawing that filled the canvas it goes back to a glyph's usual
 *  size. */
export function withGlyph(design: IconDesign, glyph: Glyph): IconDesign {
  const place = wasTheWholePicture(design)
    ? { size: FIRST_DESIGN.size, x: 0, y: 0 }
    : { size: design.size, x: design.x, y: design.y };
  return { ...design, ...place, glyph: asThick(glyph, design.glyph) };
}
