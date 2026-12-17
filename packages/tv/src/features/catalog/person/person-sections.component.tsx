import { useT } from '@kromatv/ui';
import { Box, FocusScroll, styles, Text, TopFade, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { type GridCard, PagePosterGrid } from '#tv/features/catalog/home/poster-grid.component';
import { SCREEN_PAD } from '#tv/shared/stage';

function Section({
  heading,
  hint,
  children,
}: Readonly<{ heading: string | null; hint?: string; children: ReactNode }>) {
  return (
    <Box mb={40}>
      {heading ? (
        <Box gap={4} mb={20}>
          <Text variant="subheadingTv">{heading}</Text>
          {hint ? (
            <Text variant="captionTv" color="textDim">
              {hint}
            </Text>
          ) : null}
        </Box>
      ) : null}
      {children}
    </Box>
  );
}

/** A person's library titles, then the provider's titles the library does
 *  not hold, in one page scrolled by the focus. The library takes the focus
 *  first; the provider's titles only when the library has none. */
export function PersonSections({
  held,
  elsewhere,
}: Readonly<{ held: GridCard[]; elsewhere: GridCard[] }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <TopFade style={s.scroll}>
      <FocusScroll style={s.scroll} contentStyle={s.content} offsetFromStart={REST}>
        {held.length > 0 ? (
          <Section heading={elsewhere.length > 0 ? t('discover.sectionLibrary') : null}>
            <PagePosterGrid cards={held} entry />
          </Section>
        ) : null}
        {elsewhere.length > 0 ? (
          <Section heading={t('person.filmography')} hint={t('person.filmographyHint')}>
            <PagePosterGrid cards={elsewhere} caption="under" entry={held.length === 0} />
          </Section>
        ) : null}
      </FocusScroll>
    </TopFade>
  );
}

const REST = 150;

const sDefinition = styles({
  scroll: { flex: true, minH: 0 },
  content: { px: SCREEN_PAD, pt: 32 },
});
