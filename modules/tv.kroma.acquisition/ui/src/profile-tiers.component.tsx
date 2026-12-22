import { Table, type TableColumn, useT } from '@kromatv/module-sdk';
import { Box, Row, Select, Text } from '@kromatv/ui/kit';
import { allowedQualities } from './profile-draft';
import { type LadderEdit, type Rung, TierRow } from './tier-row.component';
import { useQualityLabel } from './use-quality-label.hook';

const COLUMNS: TableColumn[] = [{ width: 52 }, { min: 180 }, { width: 64 }, { width: 64 }];

export function ProfileTiers({ profile, onChange }: Readonly<LadderEdit>) {
  const t = useT();
  const rungs = profile.tiers.map((tier, index) => ({ tier, index }));
  return (
    <Box gap={14}>
      <Row wrap between gap={12} align="flex-end">
        <Text variant="meta" color="textDim" flex minW={240}>
          {t('acq.ladderHint')}
        </Text>
        <Box w={220}>
          <CutoffSelect profile={profile} onChange={onChange} />
        </Box>
      </Row>
      <TierGroup
        title={t('acq.tiersAccepted')}
        rungs={rungs.filter((rung) => rung.tier.allowed)}
        profile={profile}
        onChange={onChange}
      />
      <TierGroup
        title={t('acq.tiersRefused')}
        rungs={rungs.filter((rung) => !rung.tier.allowed)}
        profile={profile}
        onChange={onChange}
      />
    </Box>
  );
}

function CutoffSelect({ profile, onChange }: Readonly<LadderEdit>) {
  const t = useT();
  const label = useQualityLabel();
  const allowed = allowedQualities(profile);
  const stopAt = (picked: string) => {
    const cutoff = allowed.find((quality) => quality === picked);
    if (cutoff) {
      onChange({ ...profile, cutoff });
    }
  };
  return (
    <Select.Root label={t('acq.cutoff')} value={profile.cutoff} onValueChange={stopAt}>
      <Select.Trigger size="sm" block />
      {allowed.map((quality) => (
        <Select.Item key={quality} value={quality} label={label(quality)} />
      ))}
    </Select.Root>
  );
}

function TierGroup({
  title,
  rungs,
  ...edit
}: Readonly<LadderEdit & { title: string; rungs: readonly Rung[] }>) {
  const t = useT();
  if (rungs.length === 0) {
    return null;
  }
  return (
    <Box gap={6}>
      <Text variant="overline" color="textMuted">
        {title}
      </Text>
      <Table.Root columns={COLUMNS} label={`${t('acq.ladder')} ${title}`}>
        {rungs.map(({ tier, index }) => (
          <TierRow
            key={tier.qualities.join('+') || `tier-${index}`}
            tier={tier}
            index={index}
            {...edit}
          />
        ))}
      </Table.Root>
    </Box>
  );
}
