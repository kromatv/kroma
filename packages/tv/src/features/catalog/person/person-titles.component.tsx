import { useT } from '@kromatv/ui';
import { Box, Button, EmptyState, TopFade } from '@kromatv/ui/kit';
import { type GridCard, PosterGrid } from '#tv/features/catalog/home/poster-grid.component';
import type { PersonCredits } from '#tv/features/catalog/person/use-person-credits.hook';

/** A person's library titles under their header: nothing while the lookup
 *  runs, a way to ask again when it failed, and a note when they have none. */
export function PersonTitles({
  cards,
  credits,
}: Readonly<{ cards: GridCard[] | null; credits: PersonCredits }>) {
  if (credits.failed) {
    return <LookupFailed credits={credits} />;
  }
  if (cards === null) {
    return null;
  }
  if (cards.length === 0) {
    return <NoTitles />;
  }
  return (
    <TopFade>
      <PosterGrid cards={cards} />
    </TopFade>
  );
}

function LookupFailed({ credits }: Readonly<{ credits: PersonCredits }>) {
  const t = useT();
  return (
    <Box flex px={64}>
      <EmptyState.Root size="tv" layout="fill" icon="alert-triangle">
        <EmptyState.Title>{t('network.loadFailed')}</EmptyState.Title>
        <EmptyState.Actions>
          <Button
            autoFocus
            icon="refresh"
            label={t('error.retry')}
            loading={credits.retrying}
            onPress={credits.retry}
          />
        </EmptyState.Actions>
      </EmptyState.Root>
    </Box>
  );
}

function NoTitles() {
  const t = useT();
  return (
    <Box flex px={64}>
      <EmptyState.Root size="tv" layout="fill" icon="user-x">
        <EmptyState.Title>{t('person.empty')}</EmptyState.Title>
      </EmptyState.Root>
    </Box>
  );
}
