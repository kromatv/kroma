import { outline } from '#ui/lib/icons/path-glyph';

/** Marks Tabler does not draw, in its outline style and under its export
 *  spelling, so `<Icon name="airplay" />` reads like any other glyph. */
export const KIT_GLYPHS = {
  IconAirplay: outline(
    'airplay',
    'M7 16h-3a1 1 0 0 1 -1 -1v-10a1 1 0 0 1 1 -1h16a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-3M12 15l5 6h-10z',
  ),
};
