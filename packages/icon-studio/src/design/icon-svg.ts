import { glossOf, grainOf, shadowOf } from './finish';
import { drawnGlyph, placed } from './glyph';
import { groundPaint } from './ground';
import { CANVAS, type IconDesign } from './icon-design';
import { element, escaped } from './markup';
import { FINISH_ID, GLYPH_ID } from './parts';
import { recipeOf } from './recipe';

function drawn(design: IconDesign, tail: string): string {
  const { body, box } = drawnGlyph(design.glyph);
  const ground = groundPaint(design.ground);
  const [shadow, gloss, grain] = [shadowOf(design), glossOf(design), grainOf(design)];
  const transform = placed({ ...design, box });
  return [
    element('defs', {}, ground.defs + shadow.defs + gloss.defs + grain.defs),
    element('rect', { width: CANVAS, height: CANVAS, fill: ground.fill }),
    shadow.drawn,
    element('g', { id: GLYPH_ID, transform, color: design.ink }, body),
    element('g', { id: FINISH_ID }, gloss.drawn + grain.drawn),
    tail,
  ].join('');
}

const SQUARE = {
  xmlns: 'http://www.w3.org/2000/svg',
  width: CANVAS,
  height: CANVAS,
  viewBox: `0 0 ${CANVAS} ${CANVAS}`,
};

/** The design as a picture, for a page to show while it is worked on. */
export const pictureOf = (design: IconDesign): string => element('svg', SQUARE, drawn(design, ''));

/** The design as the `icon.svg` of the module called `title`. It carries the
 *  design itself, so `readIcon` opens it again as it was left. */
export function iconSvg(design: IconDesign, title: string): string {
  const named = `<title>${escaped(title)}</title>`;
  const recipe = element('metadata', {}, escaped(recipeOf(design)));
  return `${element('svg', SQUARE, named + drawn(design, recipe))}\n`;
}
