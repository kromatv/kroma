import { Table, type TableColumn, useT } from '@kromatv/module-sdk';
import { Box, NumberField, Text } from '@kromatv/ui/kit';
import { bestFormatFirst, scoreOf, setFormatScore } from './profile-draft';
import type { CustomFormat, QualityProfile } from './rules-schemas';

const COLUMNS: TableColumn[] = [{ min: 160 }, { width: 150 }];

export interface FormatScoresProps {
  profile: QualityProfile;
  formats: readonly CustomFormat[];
  onChange: (next: QualityProfile) => void;
}

export function FormatScores({ profile, formats, onChange }: Readonly<FormatScoresProps>) {
  const t = useT();
  return (
    <Box gap={8}>
      <Text variant="meta" color="textDim">
        {t('acq.formatScoresHint')}
      </Text>
      <Table.Root columns={COLUMNS} label={t('acq.formatScores')}>
        <Table.Header>
          <Table.Column>{t('acq.colFormat')}</Table.Column>
          <Table.Column>{t('requests.colScore')}</Table.Column>
        </Table.Header>
        {bestFormatFirst(profile, formats).map(({ id, name }) => (
          <ScoreRow
            key={id}
            name={name}
            score={scoreOf(profile, id)}
            onPick={(score) => onChange(setFormatScore(profile, id, score))}
          />
        ))}
      </Table.Root>
    </Box>
  );
}

interface ScoreRowProps {
  name: string;
  score: number;
  onPick: (next: number) => void;
}

function ScoreRow({ name, score, onPick }: Readonly<ScoreRowProps>) {
  const t = useT();
  return (
    <Table.Row>
      <Table.Cell>
        <Text variant="meta" color={scoreInk(score)} lines={1}>
          {name}
        </Text>
      </Table.Cell>
      <Table.Cell>
        <NumberField
          size="sm"
          step={50}
          label={t('acq.scoreOf', { name })}
          value={score}
          onValueChange={onPick}
        />
      </Table.Cell>
    </Table.Row>
  );
}

function scoreInk(score: number): 'text' | 'textDim' | 'dangerHover' {
  if (score === 0) {
    return 'textDim';
  }
  return score < 0 ? 'dangerHover' : 'text';
}
