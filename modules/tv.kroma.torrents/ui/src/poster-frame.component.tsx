import { Box, Img } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

interface PosterFrameProps {
  url: string | null;
  children?: ReactNode;
}

/** The poster of a title at the size of a row, or `children` in its place while
 *  it has none. */
export function PosterFrame({ url, children }: Readonly<PosterFrameProps>) {
  return (
    <Box w={46} h={69} shrink={0} center radius={4} overflow="hidden" bg="tint/5">
      {url ? <Img src={url} fill /> : children}
    </Box>
  );
}
