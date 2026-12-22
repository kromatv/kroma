import { posterColors } from '@kromatv/core';
import { Box, useBreakpoint, useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import { wash } from '#web/shared/lib/style/art-styles';
import { Image } from '#web/shared/ui';

const WIDTH = { base: '30%', lg: 240 } as const;
const MAX_WIDTH = { base: 192, lg: 240 } as const;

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
    <Box
      w={WIDTH}
      maxW={MAX_WIDTH}
      aspect={2 / 3}
      shrink={0}
      overflow="hidden"
      radius="xl"
      style={wash(from, to, undefined, scope)}
    >
      <Image src={poster} fit="cover" fill />
    </Box>
  );
}
