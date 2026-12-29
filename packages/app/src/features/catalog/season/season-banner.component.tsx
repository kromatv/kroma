import { BANNER_ASPECT } from '@kromatv/core';
import { Box, Img } from '@kromatv/ui/kit';
import { useSignedInClient } from '../../../shared/platform/app-platform';

const WIDEST = 760;

/** The wide picture that heads a season's episodes, as wide as its place up to
 * the width a banner is drawn for. */
export function SeasonBanner({ url }: Readonly<{ url: string }>) {
  const { artwork } = useSignedInClient().media;
  return (
    <Box w="100%" maxW={WIDEST} aspect={BANNER_ASPECT}>
      <Img src={artwork.resolve(url, WIDEST)} radius="md" fill />
    </Box>
  );
}
