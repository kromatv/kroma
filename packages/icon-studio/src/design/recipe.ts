import { z } from 'zod';
import { FINISH_ID, GLYPH_ID } from './parts';
import { type Drawing, IconDesign } from './icon-design';
import { unescaped } from './markup';

const FORMAT = 1;

/** Everything about a design but its glyph's markup, which the icon holds
 *  already. */
export function recipeOf(design: IconDesign): string {
  const { glyph } = design;
  return JSON.stringify({
    kromaIcon: FORMAT,
    ...design,
    glyph: glyph.kind === 'drawing' ? withoutBody(glyph) : glyph,
  });
}

const withoutBody = ({ kind, name, box }: Drawing) => ({ kind, name, box });

const RECIPE = /<metadata>([^<]*)<\/metadata>/;
const BODY = new RegExp(`<g id="${GLYPH_ID}"[^>]*>(.*)</g><g id="${FINISH_ID}"`, 's');

const Recipe = z.object({ kromaIcon: z.literal(FORMAT), glyph: z.looseObject({}) }).loose();

function parsed(json: string): z.infer<typeof Recipe> | null {
  try {
    return Recipe.safeParse(JSON.parse(json)).data ?? null;
  } catch {
    return null;
  }
}

/** The design an icon the studio wrote carries, or `null`. */
export function readRecipe(svg: string): IconDesign | null {
  const recipe = parsed(unescaped(RECIPE.exec(svg)?.[1] ?? ''));
  const body = BODY.exec(svg)?.[1];
  const glyph = { ...recipe?.glyph, body };
  return IconDesign.safeParse({ ...recipe, glyph }).data ?? null;
}
