import { TABULAR, useT } from '@kromatv/module-sdk';
import { Box, Row, Skeleton, Surface, Text } from '@kromatv/ui/kit';
import { QualityPill, ScorePill } from './judgement-pills.component';
import type { QualityProfile } from './rules-schemas';
import { type RankedSample, useRankingPreview } from './use-ranking-preview.hook';

export function RankingPreview({ profile }: Readonly<{ profile: QualityProfile }>) {
  const t = useT();
  const preview = useRankingPreview(profile);
  if (preview.failed) {
    return null;
  }
  return (
    <Surface radius="lg" pad="sm" tone="raised">
      <Box gap={8}>
        <Box>
          <Text variant="label">{t('acq.rankingPreview')}</Text>
          <Text variant="meta" color="textDim">
            {t('acq.rankingPreviewHint')}
          </Text>
        </Box>
        {preview.busy ? <Skeleton h={88} radius="md" /> : null}
        {preview.rows.map((sample, at) => (
          <SampleRow key={sample.name} sample={sample} place={at + 1} />
        ))}
      </Box>
    </Surface>
  );
}

function SampleRow({ sample, place }: Readonly<{ sample: RankedSample; place: number }>) {
  const allowed = sample.rank !== null;
  return (
    <Row gap={10} align="center">
      <Text variant="meta" color="textDim" style={TABULAR} w={20} shrink={0}>
        {allowed ? place : '-'}
      </Text>
      <Text variant="meta" color={allowed ? 'text' : 'textDim'} lines={1} flex minW={0}>
        {sample.name}
      </Text>
      <QualityPill quality={sample.quality} allowed={allowed} />
      <ScorePill score={sample.score} />
    </Row>
  );
}
