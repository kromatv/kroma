import { BANNER_ASPECT } from '@kromatv/core';
import { Box, Img } from '@kromatv/ui/kit';
import { useClient } from '#tv/shared/navigation/router';

const WIDEST = 1000;

/** The wide picture that heads the episodes of the season on screen, or nothing
 * for a season with none. */
export function SeasonBanner({ url }: Readonly<{ url: string | null | undefined }>) {
  const { artwork } = useClient().media;
  if (!url) {
    return null;
  }
  return (
    <Box w={WIDEST} aspect={BANNER_ASPECT} mb={24}>
      <Img src={artwork.resolve(url, WIDEST)} radius="md" fill />
    </Box>
  );
}
