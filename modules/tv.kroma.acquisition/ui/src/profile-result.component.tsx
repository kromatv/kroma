import { useT } from '@kromatv/module-sdk';
import { Box, Row, Text } from '@kromatv/ui/kit';
import { FormatPills, QualityPill, ScorePill } from './judgement-pills.component';
import type { ProfileVerdict } from './judgement-schemas';
import { useRefusalText } from './refusal-text.hook';

/** What one profile would do with a release, and why. */
export function ProfileResult({ verdict }: Readonly<{ verdict: ProfileVerdict }>) {
  const t = useT();
  const { profileName, evaluation } = verdict;
  const refusal = useRefusalText()(verdict.refusal);
  return (
    <Box gap={8}>
      <Row wrap between gap={12} align="center">
        <Row wrap gapX={10} gapY={4} align="center">
          <Text variant="label">{profileName}</Text>
          <QualityPill quality={evaluation.quality} allowed={evaluation.qualityRank !== null} />
          <Text variant="meta" color={refusal ? 'dangerHover' : 'success'}>
            {refusal ? t('acq.testRefusedBy', { reason: refusal }) : t('acq.testWouldTake')}
          </Text>
        </Row>
        <ScorePill score={evaluation.formatScore} />
      </Row>
      {evaluation.formats.length === 0 ? (
        <Text variant="meta" color="textDim">
          {t('acq.testNoFormats')}
        </Text>
      ) : (
        <FormatPills formats={evaluation.formats} />
      )}
    </Box>
  );
}
