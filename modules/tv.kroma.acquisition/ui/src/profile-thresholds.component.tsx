import { useT } from '@kromatv/module-sdk';
import { Box, Hint, NumberField, Row, Text } from '@kromatv/ui/kit';
import type { QualityProfile } from './rules-schemas';

const FIELD_W = 170;

interface Threshold {
  field: 'minFormatScore' | 'upgradeUntilScore' | 'minUpgradeIncrement';
  label: string;
  hint: string;
  min?: number;
  step?: number;
}

const THRESHOLDS: readonly Threshold[] = [
  {
    field: 'minFormatScore',
    label: 'acq.minFormatScore',
    hint: 'acq.minFormatScoreHint',
    step: 50,
  },
  {
    field: 'upgradeUntilScore',
    label: 'acq.upgradeUntilScore',
    hint: 'acq.upgradeUntilScoreHint',
    step: 50,
  },
  {
    field: 'minUpgradeIncrement',
    label: 'acq.minUpgradeIncrement',
    hint: 'acq.minUpgradeIncrementHint',
    min: 1,
  },
];

export function ProfileThresholds({
  profile,
  onChange,
}: Readonly<{ profile: QualityProfile; onChange: (next: QualityProfile) => void }>) {
  const t = useT();
  return (
    <Row wrap gap={12} align="flex-start">
      {THRESHOLDS.map(({ field, label, hint, ...bounds }) => (
        <Box key={field} w={FIELD_W} gap={4}>
          <Text variant="meta" color="textMuted">
            {t(label)}
          </Text>
          <NumberField
            size="sm"
            label={t(label)}
            {...bounds}
            value={profile[field]}
            onValueChange={(next) => onChange({ ...profile, [field]: next })}
          />
          <Hint text={t(hint)} size={12} />
        </Box>
      ))}
    </Row>
  );
}
