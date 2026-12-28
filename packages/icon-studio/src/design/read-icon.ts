import { drawingOf } from './drawing';
import { readEarlierIcon } from './earlier-icon';
import { FIRST_DESIGN, type IconDesign } from './icon-design';
import { readRecipe } from './recipe';

const asItIs = (svg: string): IconDesign => ({
  ...FIRST_DESIGN,
  glyph: drawingOf(svg, 'icon.svg'),
  size: 1,
  shadow: 0,
  gloss: 0,
});

/** The design an `icon.svg` holds: as the studio left it, else its square and
 *  its glyph where it was drawn as KROMA's own were, else the whole picture as
 *  one drawing. `null` for a file that is not a drawing. */
export function readIcon(svg: string): IconDesign | null {
  try {
    return readRecipe(svg) ?? readEarlierIcon(svg) ?? asItIs(svg);
  } catch {
    return null;
  }
}
