import { Table, useT } from '@kromatv/module-sdk';
import { Badge, Box, Checkbox, Row, Text } from '@kromatv/ui/kit';
import { moveTier, setTierAllowed } from './profile-draft';
import type { QualityProfile, QualityTier } from './rules-schemas';
import { useQualityLabel } from './use-quality-label.hook';

export interface Rung {
  tier: QualityTier;
  index: number;
}

export interface LadderEdit {
  profile: QualityProfile;
  onChange: (next: QualityProfile) => void;
}

const MOVES = {
  up: { delta: -1, icon: 'arrow-up', label: 'acq.tierUpOf' },
  down: { delta: 1, icon: 'arrow-down', label: 'acq.tierDownOf' },
} as const;

export function TierRow({ tier, index, profile, onChange }: Readonly<Rung & LadderEdit>) {
  const t = useT();
  const label = useQualityLabel();
  const name = tier.qualities.map(label).join(' · ');
  return (
    <Table.Row>
      <Table.Cell>
        <Checkbox
          checked={tier.allowed}
          onCheckedChange={(next) => onChange(setTierAllowed(profile, index, next))}
          label={t('acq.tierAllowedOf', { name })}
        />
      </Table.Cell>
      <TierName tier={tier} name={name} isCutoff={tier.qualities.includes(profile.cutoff)} />
      <MoveCell way="up" name={name} index={index} profile={profile} onChange={onChange} />
      <MoveCell way="down" name={name} index={index} profile={profile} onChange={onChange} />
    </Table.Row>
  );
}

function MoveCell({
  way,
  name,
  index,
  profile,
  onChange,
}: Readonly<LadderEdit & { way: keyof typeof MOVES; name: string; index: number }>) {
  const t = useT();
  const { delta, icon, label } = MOVES[way];
  const moved = moveTier(profile, index, delta);
  return (
    <Table.Cell>
      <Table.Action
        tone={moved === profile ? 'textDim' : 'text'}
        icon={icon}
        label={t(label, { name })}
        onPress={() => onChange(moved)}
      />
    </Table.Cell>
  );
}

function TierName({
  tier,
  name,
  isCutoff,
}: Readonly<{ tier: QualityTier; name: string; isCutoff: boolean }>) {
  const t = useT();
  return (
    <Table.Cell>
      <Box minW={0} gap={2}>
        <Row wrap gapX={8} gapY={4} align="center">
          <Text
            variant="meta"
            color={tier.allowed ? 'text' : 'textDim'}
            lines={1}
            shrink={1}
            minW={0}
          >
            {name}
          </Text>
          {isCutoff ? <Badge tone="warning">{t('acq.cutoffHere')}</Badge> : null}
        </Row>
        {tier.name ? (
          <Text variant="meta" color="textDim" lines={1}>
            {tier.name}
          </Text>
        ) : null}
      </Box>
    </Table.Cell>
  );
}
