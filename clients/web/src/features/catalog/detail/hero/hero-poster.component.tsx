import { posterColors } from '@kromatv/core';
import { Box, styles, useBreakpoint, useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import { wash } from '#web/shared/lib/style/art-styles';
import { Image } from '#web/shared/ui';

const s = styles({
  poster: {
    w: '30%',
    maxW: 192,
    aspect: 2 / 3,
    shrink: 0,
    overflow: 'hidden',
    radius: 'xl',
    '@lg': { w: 240, maxW: 240 },
  },
});

/** The title's poster beside its text. Not rendered on a phone, where a side
 * column would crush the text, rather than hidden with its artwork fetched. */
export function HeroPoster({ artId, poster }: Readonly<{ artId: string; poster: string }>) {
  const scope = useStyleScope();
  useThemeVersion();
  const wide = useBreakpoint() !== 'base';
  if (!wide) {
    return null;
  }
  const [from, to] = posterColors(artId);
  return (
    <Box style={[s.poster, wash(from, to, undefined, scope)]}>
      <Image src={poster} fit="cover" fill />
    </Box>
  );
}
