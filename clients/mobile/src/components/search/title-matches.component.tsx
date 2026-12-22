import { Box, styles, useStyles } from '@kromatv/ui/kit';
import { type CardModel, PosterCard } from '#mobile/components/cards';
import { EmptyPage } from '#mobile/components/empty-page.component';
import { PeopleStrip } from '#mobile/components/people-strip.component';
import { PosterGrid } from '#mobile/components/poster-grid.component';
import { Loading, SectionTitle } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { usePosterPage } from '#mobile/lib/poster-page.hook';
import { SearchIdle } from './search-idle.component';
import type { useTitleSearch } from './title-search.hook';

interface TitleMatchesProps {
  search: ReturnType<typeof useTitleSearch>;
}

/** What a search found, the wait for it, or that nothing matches. */
export function TitleMatches({ search }: Readonly<TitleMatchesProps>) {
  const t = useT();
  const { library, elsewhere, people } = search;
  if (search.isPending) {
    return <Loading label={t('common.loading')} />;
  }
  if (library.length + elsewhere.length + people.length > 0) {
    return <MatchGrid search={search} />;
  }
  return search.isSuccess ? (
    <EmptyPage icon="search" title={t('search.noResults')} hint={t('search.placeholder')} />
  ) : (
    <SearchIdle />
  );
}

function MatchGrid({ search: { library, elsewhere, people } }: Readonly<TitleMatchesProps>) {
  const t = useT();
  const { gutters } = usePosterPage();

  return (
    <PosterGrid
      cards={library}
      gutters={gutters}
      header={
        <>
          <PeopleStrip people={people} />
          {library.length > 0 ? <SectionTitle>{t('discover.sectionLibrary')}</SectionTitle> : null}
        </>
      }
      footer={elsewhere.length > 0 ? <BeyondLibrary cards={elsewhere} /> : undefined}
    />
  );
}

function BeyondLibrary({ cards }: Readonly<{ cards: readonly CardModel[] }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const { gutters, cardW } = usePosterPage();

  return (
    <Box>
      <SectionTitle>{t('discover.sectionDiscover')}</SectionTitle>
      <Box style={[s.posters, gutters.style]}>
        {cards.map((card) => (
          <PosterCard key={card.key} card={card} width={cardW} labelled />
        ))}
      </Box>
    </Box>
  );
}

const sDefinition = styles({
  posters: { row: true, wrap: true, gap: 12 },
});
