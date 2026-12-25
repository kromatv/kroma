import type { BandPage } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Box } from '@kromatv/ui/kit';
import { BROWSE_HEADING } from '#web/features/catalog/browse/browse-heading';
import { BrowseTitle } from '#web/features/catalog/browse/browse-title.component';
import { PageFrame, SkeletonRow } from '#web/shared/ui';

/** A browse page while its titles are read. */
export function BrowsePending({ page }: Readonly<{ page: BandPage }>) {
  const t = useT();
  return (
    <PageFrame>
      <BrowseTitle>{t(BROWSE_HEADING[page])}</BrowseTitle>
      <Box mt={24}>
        <SkeletonRow count={14} />
      </Box>
    </PageFrame>
  );
}
