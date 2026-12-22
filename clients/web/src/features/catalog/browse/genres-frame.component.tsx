import { useT } from '@kromatv/ui';
import { Box, PageHeader } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { PageFrame, SkeletonRow } from '#web/shared/ui';

/** The page every genre of the library stands on, under its title. */
export function GenresFrame({ children }: Readonly<{ children: ReactNode }>) {
  const t = useT();
  return (
    <PageFrame>
      <PageHeader.Root>
        <PageHeader.Title>{t('nav.genres')}</PageHeader.Title>
      </PageHeader.Root>
      {children}
    </PageFrame>
  );
}

/** The genres page while the library is on its way. */
export function GenresPending() {
  return (
    <GenresFrame>
      <Box mt={24}>
        <SkeletonRow count={10} />
      </Box>
    </GenresFrame>
  );
}
