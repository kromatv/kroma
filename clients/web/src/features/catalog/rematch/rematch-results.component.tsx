import type { MatchCandidate } from '@kromatv/client/media';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, Section } from '@kromatv/ui/kit';
import { useMemo } from 'react';
import { CandidateCard } from '#web/features/catalog/rematch/rematch-card.component';
import { type CandidateBand, rankCandidates } from '#web/features/catalog/rematch/rematch-ranking';
import type { Applying } from '#web/features/catalog/rematch/use-match.hook';
import { TileGrid } from '#web/shared/ui/posters/tile-grid.component';

const BAND_LABEL: Record<CandidateBand, MessageKey> = {
  likely: 'rematch.groupLikely',
  other: 'rematch.groupOther',
};

export interface RematchResultsProps {
  results: readonly MatchCandidate[];
  applying: Applying;
  onPick: (tmdbId: number) => void;
}

/** The ranked candidates, grouped by how much the matcher believes in them. */
export function RematchResults({ results, applying, onPick }: Readonly<RematchResultsProps>) {
  const t = useT();
  const groups = useMemo(() => rankCandidates(results), [results]);
  return (
    <Box gap={24}>
      {groups.map((group) => (
        <Section.Root key={group.band}>
          {groups.length > 1 ? (
            <Section.Header>
              <Section.Title>{t(BAND_LABEL[group.band])}</Section.Title>
            </Section.Header>
          ) : null}
          <TileGrid>
            {() =>
              group.items.map((candidate) => (
                <CandidateCard
                  key={candidate.tmdbId}
                  candidate={candidate}
                  busy={applying === candidate.tmdbId}
                  disabled={applying !== null}
                  onPick={() => onPick(candidate.tmdbId)}
                />
              ))
            }
          </TileGrid>
        </Section.Root>
      ))}
    </Box>
  );
}
