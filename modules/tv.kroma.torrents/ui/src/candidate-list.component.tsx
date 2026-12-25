import { useT } from '@kromatv/module-sdk';
import { Box, EmptyState, Row, ScrollArea, Spinner } from '@kromatv/ui/kit';
import { CandidateRow } from './candidate-row.component';
import type { MatchCandidateView } from './schemas';

interface CandidateListProps {
  searching: boolean;
  candidates: readonly MatchCandidateView[] | null;
  currentTmdbId?: number | null;
  busy?: boolean;
  maxH: number;
  onPick: (candidate: MatchCandidateView) => void;
}

/** The titles a search found, best first. `candidates` is null while nothing
 *  was asked yet, which is not the same as nothing found. */
export function CandidateList({
  searching,
  candidates,
  currentTmdbId,
  busy = false,
  maxH,
  onPick,
}: Readonly<CandidateListProps>) {
  return (
    <ScrollArea maxH={maxH}>
      <Box gap={6}>
        {searching ? <Searching /> : null}
        {!searching && candidates?.length === 0 ? <NothingFound /> : null}
        {candidates?.map((candidate) => (
          <CandidateRow
            key={candidate.tmdbId}
            candidate={candidate}
            current={candidate.tmdbId === currentTmdbId}
            busy={busy}
            onPick={() => onPick(candidate)}
          />
        ))}
      </Box>
    </ScrollArea>
  );
}

function Searching() {
  return (
    <Row center py={24}>
      <Spinner />
    </Row>
  );
}

function NothingFound() {
  const t = useT();
  return (
    <Box py={20}>
      <EmptyState.Root icon="search-off">
        <EmptyState.Title>{t('downloads.linkNoResults')}</EmptyState.Title>
      </EmptyState.Root>
    </Box>
  );
}
