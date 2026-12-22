import type { ScoredReleaseView } from '@kromatv/client/requests';
import { Box, Row, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { IndexerLink } from './indexer-link.component';
import { ScorePill } from './judgement-pills.component';
import { ReleaseFacts } from './release-facts.component';
import { ReleaseMeta } from './release-meta.component';
import { ReleaseNumbers } from './release-numbers.component';

const SCORE_W = 64;
const BUTTON_W = 128;
const LINK_W = 40;
const TRAIL_W = SCORE_W + 16 + LINK_W + 8 + BUTTON_W;

interface ReleaseFaceProps {
  release: ScoredReleaseView;
  open: boolean;
  button: ReactNode;
}

export function StackedFace({ release, open, button }: Readonly<ReleaseFaceProps>) {
  return (
    <Box pointerEvents="box-none" p={14} gap={12}>
      <Box minW={0} gap={6} pointerEvents="none">
        <ReleaseLines release={release} open={open} />
      </Box>
      <Row gap={16} align="center" pointerEvents="none">
        <ReleaseNumbers release={release} aligned={false} />
        {release.score == null ? null : <ScorePill score={release.score} />}
      </Row>
      <Row gap={8} align="center" pointerEvents="box-none">
        <DetailsLink release={release} />
        <Box flex>{button}</Box>
      </Row>
    </Box>
  );
}

export function WideFace({ release, open, button }: Readonly<ReleaseFaceProps>) {
  return (
    <Row pointerEvents="box-none" px={18} py={14} gap={24} align="center">
      <Box flex minW={0} gap={6} pointerEvents="none">
        <ReleaseLines release={release} open={open} />
      </Box>
      <ReleaseNumbers release={release} aligned />
      <Row w={TRAIL_W} justify="flex-end" align="center" gap={16} pointerEvents="box-none">
        {release.score == null ? null : (
          <Row w={SCORE_W} justify="flex-end" pointerEvents="none">
            <ScorePill score={release.score} />
          </Row>
        )}
        <Box w={LINK_W}>
          <DetailsLink release={release} />
        </Box>
        {button ? <Box minW={BUTTON_W}>{button}</Box> : null}
      </Row>
    </Row>
  );
}

function ReleaseLines({ release, open }: Readonly<Omit<ReleaseFaceProps, 'button'>>) {
  return (
    <>
      <ReleaseFacts release={release} />
      <Text variant="meta" font="mono" color="textDim" lines={open ? undefined : 1}>
        {release.title}
      </Text>
      <ReleaseMeta release={release} />
    </>
  );
}

function DetailsLink({ release }: Readonly<{ release: ScoredReleaseView }>) {
  if (!release.detailsUrl) {
    return null;
  }
  return (
    <IndexerLink href={release.detailsUrl} indexer={release.indexerName} title={release.title} />
  );
}
