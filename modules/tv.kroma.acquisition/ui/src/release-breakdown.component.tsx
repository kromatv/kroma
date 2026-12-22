import type { ScoredReleaseView } from '@kromatv/client/requests';
import { TABULAR, useFormat, useT } from '@kromatv/module-sdk';
import { Box, Divider, Icon, Row, Text } from '@kromatv/ui/kit';
import { useRefusalText } from './refusal-text.hook';
import { rankingLines, type ScoreLine, weighingFormats } from './score-lines';
import { useScoreLineText } from './score-line-text.hook';

const COLUMN_MIN = 260;
const SCORE_MAX = 400;

type ReleaseProps = Readonly<{ release: ScoredReleaseView }>;

export function ScoreBreakdown({ release }: ReleaseProps) {
  const t = useT();
  return (
    <Box px={18} py={16} bg="surface1">
      <Row wrap gapX={48} gapY={20} align="flex-start">
        <Box flex minW={COLUMN_MIN} maxW={SCORE_MAX} gap={6}>
          <Text variant="overline" color="textMuted">
            {t('acq.breakdownScore')}
          </Text>
          <Weights release={release} />
          {release.score == null ? null : <Total score={release.score} />}
        </Box>
        <Box flex minW={COLUMN_MIN} gap={6}>
          <Text variant="overline" color="textMuted">
            {t('acq.breakdownDetails')}
          </Text>
          <Ranking release={release} />
          <Origin release={release} />
        </Box>
      </Row>
    </Box>
  );
}

function Weights({ release }: ReleaseProps) {
  const t = useT();
  const refusal = useRefusalText()(release.refusal, release.rejected);
  const formats = weighingFormats(release.breakdown);
  return (
    <>
      {refusal ? (
        <Text variant="meta" color="dangerHover">
          {t('acq.refusedBy', { reason: refusal })}
        </Text>
      ) : null}
      {formats.map((line) => (
        <Weight key={`${line.rule}-${line.note}`} line={line} />
      ))}
      {formats.length === 0 && !refusal ? (
        <Text variant="meta" color="textDim">
          {t('acq.noScoredFormat')}
        </Text>
      ) : null}
    </>
  );
}

function Weight({ line }: Readonly<{ line: ScoreLine }>) {
  const lineText = useScoreLineText();
  return (
    <Row between gap={12}>
      <Text variant="meta" color="textDim" lines={1} shrink={1} minW={0}>
        {lineText(line)}
      </Text>
      <Text
        variant="meta"
        color={line.delta > 0 ? 'success' : 'dangerHover'}
        shrink={0}
        style={TABULAR}
      >
        {signed(line.delta)}
      </Text>
    </Row>
  );
}

function Total({ score }: Readonly<{ score: number }>) {
  const t = useT();
  return (
    <>
      <Divider color="tint/5" spacing={4} />
      <Row between gap={12}>
        <Text variant="meta" color="text">
          {t('acq.scoreTotal')}
        </Text>
        <Text variant="meta" color="text" style={TABULAR}>
          {signed(score)}
        </Text>
      </Row>
    </>
  );
}

function Ranking({ release }: ReleaseProps) {
  const lineText = useScoreLineText();
  return rankingLines(release.breakdown).map((line) => (
    <Text key={`${line.rule}-${line.note}`} variant="meta" color="textDim">
      {lineText(line)}
    </Text>
  ));
}

function Origin({ release }: ReleaseProps) {
  const t = useT();
  const fmt = useFormat();
  const { publishedAt, seeders, leechers, detailsUrl } = release;
  return (
    <>
      {publishedAt ? (
        <Text variant="meta" color="textDim">
          {t('acq.publishedOn', { date: fmt.stamp(publishedAt) ?? '' })}
        </Text>
      ) : null}
      {leechers == null ? null : (
        <Text variant="meta" color="textDim">
          {t('acq.peers', { seeders: seeders ?? 0, leechers })}
        </Text>
      )}
      {detailsUrl ? <TrackerLink href={detailsUrl} /> : null}
    </>
  );
}

function TrackerLink({ href }: Readonly<{ href: string }>) {
  const t = useT();
  return (
    <a href={href} target="_blank" rel="noreferrer">
      <Row gap={5} align="center" mt={4}>
        <Text variant="meta" color="accentText">
          {t('downloads.viewOnTracker')}
        </Text>
        <Icon name="external-link" size={12} thickness={2} color="accentText" />
      </Row>
    </a>
  );
}

const signed = (points: number) => (points > 0 ? `+${points}` : String(points));
