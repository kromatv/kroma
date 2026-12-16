import { posterGradient, resolveImageUrl } from '@kromatv/core';
import { useAdminHost } from '@kromatv/module-sdk';
import { Box, type BoxStyleProps, Img } from '@kromatv/ui/kit';

interface PosterArtProps extends Pick<BoxStyleProps, 'w' | 'h' | 'aspect' | 'radius'> {
  url: string | null;
  title: string;
}

/** A title's artwork from the server, over the gradient its title seeds while
 *  the art loads or where there is none. */
export function PosterArt({ url, title, ...box }: Readonly<PosterArtProps>) {
  const { apiBase } = useAdminHost();
  return (
    <Box {...box} shrink={0} overflow="hidden">
      <Img
        src={resolveImageUrl(apiBase, url)}
        background={posterGradient(title)}
        fit="cover"
        fill
      />
    </Box>
  );
}
