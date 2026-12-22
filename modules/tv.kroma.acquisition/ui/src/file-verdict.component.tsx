import { useT } from '@kromatv/module-sdk';
import { Badge, type BadgeTone, Row, Text, useBreakpoint } from '@kromatv/ui/kit';
import { type FileVerdict as Verdict, verdictOf } from './judged-file';
import type { JudgedFile } from './judgement-schemas';
import { type QualityGoal, shortfallsOf } from './quality-target';
import { useShortfallText } from './use-goal-text.hook';

const VERDICT_TONE: Record<Verdict, BadgeTone> = {
  reached: 'success',
  below: 'warning',
  kept: 'neutral',
};

interface FileVerdictProps {
  file: JudgedFile;
  goal: QualityGoal | null;
}

export function FileVerdict({ file, goal }: Readonly<FileVerdictProps>) {
  const t = useT();
  const verdict = verdictOf(file, goal);
  return (
    <Row wrap gapX={10} gapY={4} align="center" minW={0}>
      <Badge tone={VERDICT_TONE[verdict]}>{t(`acq.verdict.${verdict}`)}</Badge>
      {verdict === 'below' ? <Shortfalls file={file} goal={goal} /> : null}
    </Row>
  );
}

function Shortfalls({ file, goal }: Readonly<FileVerdictProps>) {
  const shortfallText = useShortfallText();
  const narrow = useBreakpoint() === 'base';
  if (goal?.kind !== 'target') {
    return null;
  }
  const reasons = shortfallsOf(goal, file.evaluation).map((reason) => shortfallText(reason, goal));
  const lines = narrow ? reasons : [reasons.join(' · ')].filter(Boolean);
  return lines.map((line) => (
    <Text key={line} variant="meta" color="textMuted">
      {line}
    </Text>
  ));
}
