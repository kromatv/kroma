import { useT } from '@kromatv/ui';
import { Box, Button, EmptyState } from '@kromatv/ui/kit';
import type { GridCard } from '#tv/features/catalog/home/poster-grid.component';
import { personBody } from '#tv/features/catalog/person/person-body';
import { PersonSections } from '#tv/features/catalog/person/person-sections.component';
import type { PersonCredits } from '#tv/features/catalog/person/use-person-credits.hook';

const NONE: GridCard[] = [];

/** A person's titles under their header, the library's then the provider's
 *  others: nothing while the lookups run, a way to ask again when the
 *  library's failed, and a note when there is no title at all. */
export function PersonTitles({
  cards,
  elsewhere,
  credits,
}: Readonly<{ cards: GridCard[] | null; elsewhere: GridCard[] | null; credits: PersonCredits }>) {
  if (credits.failed) {
    return <LookupFailed credits={credits} />;
  }
  const body = personBody(cards, elsewhere);
  if (body === 'waiting') {
    return null;
  }
  if (body === 'none') {
    return <NoTitles />;
  }
  return <PersonSections held={cards ?? NONE} elsewhere={elsewhere ?? NONE} />;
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
