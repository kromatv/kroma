import { Box } from '#ui/components/atoms/box';
import { Icon } from '#ui/components/atoms/icon';
import { Img } from '#ui/components/atoms/img';
import { styles, useStyles } from '#ui/core';
import { hasGlyph } from '#ui/lib/icons/glyphs';

const MARK_FADE_MS = 120;
const GLYPH_SHARE = 0.82;

const sDefinition = styles({
  tiled: { width: '72%', height: '72%' },
  whole: { width: '100%', height: '100%' },
});

interface ProviderMarkProps {
  /** The glyph drawn when there is no logo. A name the kit has no glyph for
   *  draws a key. */
  icon: string;
  /** The logo's full address. */
  src?: string | null;
  /** The mark's width and height, in px. Defaults to 22. */
  size?: number;
  /** Drops the white tile, for a logo already drawn for the surface it sits
   *  on. */
  plain?: boolean;
}

/** A sign-in provider's mark: its logo on a white tile, so a logo of any
 *  colour reads on either ground, or its icon when it has no logo. */
function ProviderMark({ icon, src, size = 22, plain = false }: Readonly<ProviderMarkProps>) {
  const s = useStyles(sDefinition);
  if (!src) {
    return <Icon name={hasGlyph(icon) ? icon : 'key'} size={Math.round(size * GLYPH_SHARE)} />;
  }
  return (
    <Box center w={size} h={size} shrink={0} radius="xs" bg={plain ? undefined : 'white'}>
      <Img
        src={src}
        fit="contain"
        noCrossFade
        duration={MARK_FADE_MS}
        style={plain ? s.whole : s.tiled}
      />
    </Box>
  );
}

export type { ProviderMarkProps };
export { ProviderMark };
