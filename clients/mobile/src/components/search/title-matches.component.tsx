import { apiErrorText } from '@kromatv/client';
import { Box, Callout, styles } from '@kromatv/ui/kit';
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

/** What a search found, under why part of it could not be searched, the wait
 *  for it, or that nothing matches. */
export function TitleMatches({ search }: Readonly<TitleMatchesProps>) {
  const t = useT();
  const { library, elsewhere, people } = search;
  if (library.length + elsewhere.length + people.length > 0) {
    return <MatchGrid search={search} />;
  }
  if (search.isFetching) {
    return <Loading label={t('common.loading')} />;
  }
  return search.error ? (
    <>
      <SearchFailed error={search.error} />
      <SearchIdle />
    </>
  ) : (
    <EmptyPage icon="search" title={t('search.noResults')} hint={t('search.placeholder')} />
  );
}

function SearchFailed({ error }: Readonly<{ error: unknown }>) {
  const t = useT();
  const { gutters } = usePosterPage();
  return (
    <Box style={gutters.style} mb={12}>
      <Callout.Root tone="danger" size="sm" icon="alert-triangle">
        <Callout.Title>{t('requests.searchFailed')}</Callout.Title>
        <Callout.Detail>{apiErrorText(error, t('error.serverBody'))}</Callout.Detail>
      </Callout.Root>
    </Box>
  );
}

function MatchGrid({ search }: Readonly<TitleMatchesProps>) {
  const { library, elsewhere, people, error, isNamedByTitle } = search;
  const t = useT();
  const { gutters } = usePosterPage();
  const matched = <PeopleStrip people={people} />;

  return (
    <PosterGrid
      cards={library}
      gutters={gutters}
      header={
        <>
          {error ? <SearchFailed error={error} /> : null}
          {isNamedByTitle ? null : matched}
          {library.length > 0 ? <SectionTitle>{t('discover.sectionLibrary')}</SectionTitle> : null}
        </>
      }
      footer={
        <>
          {isNamedByTitle ? matched : null}
          {elsewhere.length > 0 ? <BeyondLibrary cards={elsewhere} /> : null}
        </>
      }
    />
  );
}

function BeyondLibrary({ cards }: Readonly<{ cards: readonly CardModel[] }>) {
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

const s = styles({
  posters: { row: true, wrap: true, gap: 12 },
});
