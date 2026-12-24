import type { TmdbCredit } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Box, EmptyState, Text } from '@kromatv/ui/kit';
import { type CatalogEntry, CatalogGrid } from '#web/features/catalog/catalog-grid.component';
import { TmdbFilmography } from '#web/features/catalog/person/tmdb-filmography.component';

interface PersonTitlesProps {
  held: CatalogEntry[];
  elsewhere: readonly TmdbCredit[];
}

function HeldTitles({ entries, headed }: Readonly<{ entries: CatalogEntry[]; headed: boolean }>) {
  const t = useT();
  return (
    <section>
      {headed ? (
        <Text variant="h2" mb={20}>
          {t('discover.sectionLibrary')}
        </Text>
      ) : null}
      <CatalogGrid entries={entries} />
    </section>
  );
}

/** What a person did: the titles held here, then the credits held nowhere. The
 *  held ones take a heading only when there is something to tell them from. */
export function PersonTitles({ held, elsewhere }: Readonly<PersonTitlesProps>) {
  const t = useT();
  const holds = held.length > 0;
  const more = elsewhere.length > 0;
  if (!holds && !more) {
    return (
      <EmptyState.Root icon="user-x">
        <EmptyState.Title>{t('person.empty')}</EmptyState.Title>
      </EmptyState.Root>
    );
  }
  return (
    <>
      {holds ? <HeldTitles entries={held} headed={more} /> : null}
      {more ? (
        <Box mt={holds ? 48 : 0}>
          <TmdbFilmography credits={elsewhere} />
        </Box>
      ) : null}
    </>
  );
}
