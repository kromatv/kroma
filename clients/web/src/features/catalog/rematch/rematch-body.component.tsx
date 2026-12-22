import { useT } from '@kromatv/ui';
import { Box, Button, Callout, Spinner, Text } from '@kromatv/ui/kit';
import { RematchResults } from '#web/features/catalog/rematch/rematch-results.component';
import type { CandidateSearch } from '#web/features/catalog/rematch/use-candidates.hook';
import type { Match } from '#web/features/catalog/rematch/use-match.hook';

export interface RematchBodyProps {
  search: CandidateSearch;
  match: Match;
  onEdit: () => void;
}

/** What TMDB answered, under what went wrong last. */
export function RematchBody({ search, match, onEdit }: Readonly<RematchBodyProps>) {
  const problem = match.refusal ?? search.failure;
  return (
    <>
      {problem ? (
        <Callout.Root tone="danger">
          <Callout.Title>{problem}</Callout.Title>
        </Callout.Root>
      ) : null}
      <Candidates search={search} match={match} onEdit={onEdit} />
    </>
  );
}

function Candidates({ search, match, onEdit }: Readonly<RematchBodyProps>) {
  if (search.isPending) {
    return (
      <Box align="center" py={64}>
        <Spinner size={26} color="white/40" />
      </Box>
    );
  }
  if (!search.found) {
    return null;
  }
  const { results } = search.found;
  return results.length > 0 ? (
    <RematchResults results={results} applying={match.applying} onPick={match.apply} />
  ) : (
    <NothingFound onEdit={onEdit} />
  );
}

function NothingFound({ onEdit }: Readonly<{ onEdit: () => void }>) {
  const t = useT();
  return (
    <Box align="center" gap={12} py={56}>
      <Text variant="meta" color="white/40" textAlign="center">
        {t('rematch.noResults')}
      </Text>
      <Text variant="meta" color="white/40" textAlign="center">
        {t('rematch.noResultsHint')}
      </Text>
      <Button
        variant="glass"
        size="sm"
        icon="pencil"
        label={t('titleInfo.action')}
        onPress={onEdit}
      />
    </Box>
  );
}
