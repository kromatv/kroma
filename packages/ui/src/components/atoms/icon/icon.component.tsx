import { useStyleScope } from '#ui/core/style-context';
import { useDirection } from '#ui/lib/language/direction';
import { type IconProps, resolveIcon } from '#ui/lib/icons/glyph';
import { drawnGlyph } from '#ui/lib/icons/drawn-glyph';
import { useGlyphs } from '#ui/lib/icons/library';
import { mirrorsInRtl } from '#ui/lib/icons/mirrored';

export type { IconName, IconProps } from '#ui/lib/icons/glyph';

function Icon(props: Readonly<IconProps>) {
  const scope = useStyleScope();
  const { glyphs, awaited } = useGlyphs(props.name);
  const mirror = useDirection() === 'rtl' && mirrorsInRtl(props.name);
  const glyph = resolveIcon(props, glyphs.glyphFor, scope);
  return drawnGlyph({ ...glyph, opacity: awaited ? 0 : glyph.opacity, mirror });
}

export { Icon };
