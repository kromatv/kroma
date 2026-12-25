import { useStyleScope } from '#ui/core/style-context';
import { useDirection } from '#ui/lib/language/direction';
import { type IconProps, resolveIcon } from '#ui/lib/icons/glyph';
import { drawnGlyph } from '#ui/lib/icons/drawn-glyph';
import { useGlyphs } from '#ui/lib/icons/library';
import { mirrorsInRtl } from '#ui/lib/icons/mirrored';
import { followsGroup } from '#ui/lib/style/coat-of';
import { useGroupCoats } from '#ui/lib/style/group-coats.hook';

export type { IconName, IconProps } from '#ui/lib/icons/glyph';

function useIconPlace(name: IconProps['name']) {
  const scope = useStyleScope();
  const { glyphs, awaited } = useGlyphs(name);
  const mirror = useDirection() === 'rtl' && mirrorsInRtl(name);
  return { scope, glyphs, awaited, mirror };
}

function drawIn(
  { scope, glyphs, awaited, mirror }: ReturnType<typeof useIconPlace>,
  props: Readonly<IconProps>,
) {
  const glyph = resolveIcon(props, glyphs.glyphFor, scope);
  const opacity = awaited ? 0 : glyph.opacity;
  return drawnGlyph({ ...glyph, opacity, mirror, style: props.style });
}

function Icon(props: Readonly<IconProps>) {
  const place = useIconPlace(props.name);
  return followsGroup(props.style) ? <LiveIcon {...props} /> : drawIn(place, props);
}

function LiveIcon(props: Readonly<IconProps>) {
  const place = useIconPlace(props.name);
  const coats = useGroupCoats(props.style);
  return drawIn(place, { ...props, style: [props.style, coats] });
}

export { Icon };
