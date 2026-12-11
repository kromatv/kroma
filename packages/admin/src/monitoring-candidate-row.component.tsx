import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  Box,
  CheckboxFace,
  EmptyState,
  type IconName,
  ListRow,
  Row,
  Skeleton,
  Text,
} from '@kromatv/ui/kit';
import { KindPill } from '#admin/kind-pill.component';
import type { MonitorCandidate } from '#admin/monitoring-model';
import { PosterArt } from '#admin/poster-art.component';

const CHECKBOX = 'checkbox';

interface CandidateRowProps {
  candidate: MonitorCandidate;
  picked: boolean;
  onToggle: () => void;
}

export function CandidateRow({ candidate, picked, onToggle }: Readonly<CandidateRowProps>) {
  return (
    <ListRow.Root
      chevron={false}
      role={CHECKBOX}
      checked={picked}
      label={candidate.title}
      onPress={onToggle}
    >
      <ListRow.Leading>
        <Row gap={12} align="center">
          <CheckboxFace checked={picked} />
          <PosterArt url={candidate.posterUrl} title={candidate.title} w={36} h={52} radius="xs" />
        </Row>
      </ListRow.Leading>
      <ListRow.Label>{candidate.title}</ListRow.Label>
      <Row gap={8} align="center" wrap>
        <KindPill kind={candidate.kind} />
        {candidate.year ? (
          <Text variant="meta" color="textDim">
            {String(candidate.year)}
          </Text>
        ) : null}
      </Row>
    </ListRow.Root>
  );
}

const PLACEHOLDERS = [0, 1, 2, 3];

function CandidatesSkeleton() {
  return (
    <Box gap={8} aria-busy>
      {PLACEHOLDERS.map((row) => (
        <Skeleton key={row} w="100%" h={72} radius="xl" />
      ))}
    </Box>
  );
}

/** Where the titles a person may follow come from: the library, or TMDB. */
export type CandidateSource = 'library' | 'tmdb';

type Empty = 'idle' | 'none' | 'empty' | 'noMatch';

const EMPTY: Readonly<Record<Empty, { icon: IconName; key: MessageKey }>> = {
  idle: { icon: 'search', key: 'monitoring.addExternalIdle' },
  none: { icon: 'search', key: 'monitoring.addExternalNothing' },
  empty: { icon: 'circle-check', key: 'monitoring.addEmpty' },
  noMatch: { icon: 'search', key: 'monitoring.addNoMatch' },
};

interface NothingProps {
  source: CandidateSource;
  loading: boolean;
  searched: boolean;
  offers: boolean;
  answered: boolean;
}

function emptyOf({ source, searched, offers, answered }: NothingProps): Empty | null {
  if (source === 'library') {
    return offers ? 'noMatch' : 'empty';
  }
  if (!searched) {
    return 'idle';
  }
  return answered ? 'none' : null;
}

export function NothingShown(props: Readonly<NothingProps>) {
  const t = useT();
  if (props.loading) {
    return <CandidatesSkeleton />;
  }
  const empty = emptyOf(props);
  if (!empty) {
    return null;
  }
  return (
    <EmptyState.Root icon={EMPTY[empty].icon}>
      <EmptyState.Title>{t(EMPTY[empty].key)}</EmptyState.Title>
    </EmptyState.Root>
  );
}
