import { PageMain, styles } from '@kromatv/ui/kit';
import { Box, Column } from '@kromatv/ui/kit/atoms/box';
import { type ReactNode, useState } from 'react';
import { LinguaFooter } from '#site/components/lingua-footer.component';
import { LinguaHeader } from '#site/components/lingua-header.component';
import { HeaderHeight, useScrollPadding } from '#site/lib/use-header-height.hook';

const s = styles({ page: { px: 16, pt: 20, pb: 56, '@md': { pt: 28 } } });

/** A Lingua page: the header, pinned to the top of the window, then `children` in one centred column with the app's rhythm, then the footer. */
export function LinguaPage({ children }: Readonly<{ children: ReactNode }>) {
  const [header, setHeader] = useState(0);
  useScrollPadding(header);
  return (
    <HeaderHeight.Provider value={header}>
      <Box bg="bg" minH="100%">
        <LinguaHeader onHeight={setHeader} />
        <Box grow={1}>
          <PageMain>
            <Box style={s.page}>
              <Column gap={24} w="100%" maxW={1080} mx="auto">
                {children}
              </Column>
            </Box>
          </PageMain>
        </Box>
        <LinguaFooter />
      </Box>
    </HeaderHeight.Provider>
  );
}
