import { PageMain, styles } from '@kromatv/ui/kit';
import { Box, Column } from '@kromatv/ui/kit/atoms/box';
import type { ReactNode } from 'react';
import { SiteFooter } from '#site/components/site-footer.component';
import { SiteHeader } from '#site/components/site-header.component';

interface SitePageProps {
  registry: string;
  children: ReactNode;
}

/** The frame of every page: the header, one column, the footer. */
export function SitePage({ registry, children }: Readonly<SitePageProps>) {
  return (
    <Box bg="bg" minH="100%">
      <SiteHeader title="Modules" />
      <PageMain>
        <Box style={s.page}>
          <Column gap={40} w="100%" maxW={1080} mx="auto">
            {children}
          </Column>
        </Box>
      </PageMain>
      <SiteFooter registry={registry} />
    </Box>
  );
}

const s = styles({
  page: { px: 16, py: 24, '@md': { px: 28, py: 40 } },
});
