import { useT } from '@kromatv/module-sdk';
import { Badge, Box, Button, Row, Text } from '@kromatv/ui/kit';
import { percentOf } from './download-state';
import { PosterFrame } from './poster-frame.component';
import type { MatchCandidateView } from './schemas';
import { titleLine } from './title-line';

const CONFIDENT = 0.55;
const PLAUSIBLE = 0.35;

function toneFor(score: number): 'success' | 'info' | 'neutral' {
  if (score >= CONFIDENT) {
    return 'success';
  }
  if (score >= PLAUSIBLE) {
    return 'info';
  }
  return 'neutral';
}

interface CandidateRowProps {
  candidate: MatchCandidateView;
  current: boolean;
  busy: boolean;
  onPick: () => void;
}

export function CandidateRow({ candidate, current, busy, onPick }: Readonly<CandidateRowProps>) {
  const t = useT();
  return (
    <Row gap={12} p={8} radius="lg" bg={current ? 'tint/8' : 'transparent'}>
      <PosterFrame url={candidate.posterUrl} />
      <Box flex minW={0} gap={2}>
        <Row gap={8} minW={0}>
          <Text variant="label" lines={1} shrink={1} minW={0}>
            {titleLine(candidate)}
          </Text>
          <Badge tone={toneFor(candidate.score)}>{percentOf(candidate.score)}</Badge>
          {current ? <Badge tone="info">{t('downloads.linkCurrent')}</Badge> : null}
        </Row>
        {candidate.overview ? (
          <Text variant="meta" color="text/40" lines={2}>
            {candidate.overview}
          </Text>
        ) : null}
      </Box>
      <Button
        variant="glass"
        size="sm"
        label={t('downloads.linkPick')}
        onPress={onPick}
        disabled={busy}
      />
    </Row>
  );
}
