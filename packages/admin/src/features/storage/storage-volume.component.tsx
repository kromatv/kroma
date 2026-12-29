import type { Volume } from '@kromatv/client/admin';
import { useFormat, useT } from '@kromatv/ui';
import { Box, ListRow, Progress, Row, Section, Text } from '@kromatv/ui/kit';
import { percentUsed } from '#admin/features/storage/storage-usage';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

const NEAR_FULL = 80;

type FillColor = 'danger' | 'accent';

function VolumeName({ volume }: Readonly<{ volume: Volume }>) {
  return (
    <Box flex minW={0} gap={2}>
      <ListRow.Label>{volume.name || volume.mount}</ListRow.Label>
      <ListRow.Hint>{`${volume.mount} · ${volume.fs}`}</ListRow.Hint>
    </Box>
  );
}

function VolumeFigures({ volume, color }: Readonly<{ volume: Volume; color: FillColor }>) {
  const t = useT();
  const fmt = useFormat();
  return (
    <Box shrink={0} align="flex-end" gap={2}>
      <Text color="textMuted" tabular>
        {`${fmt.bytes(volume.usedBytes)} / ${fmt.bytes(volume.totalBytes)}`}
      </Text>
      <Text variant="meta" color={color} tabular>
        {t('admin.pctUsed', { pct: percentUsed(volume) })}
      </Text>
    </Box>
  );
}

function VolumeLine({ volume }: Readonly<{ volume: Volume }>) {
  const pct = percentUsed(volume);
  const color = pct >= NEAR_FULL ? 'danger' : 'accent';
  return (
    <ListRow.Line>
      <Box gap={10}>
        <Row between align="flex-start" gap={16}>
          <VolumeName volume={volume} />
          <VolumeFigures volume={volume} color={color} />
        </Row>
        <Progress
          label={volume.name || volume.mount}
          value={pct / 100}
          color={color}
          thickness={9}
          rounded
        />
      </Box>
    </ListRow.Line>
  );
}

function VolumeList({ volumes }: Readonly<{ volumes: readonly Volume[] }>) {
  if (volumes.length === 0) {
    return <EmptyNote icon="database" title="admin.noVolumes" />;
  }
  return (
    <ListRow.Group>
      {volumes.map((volume) => (
        <VolumeLine key={volume.mount} volume={volume} />
      ))}
    </ListRow.Group>
  );
}

/** Every disk the server sees, with how full it is. */
export function StorageVolumes({ volumes }: Readonly<{ volumes: readonly Volume[] }>) {
  const t = useT();
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.volumes')}</Section.Title>
      </Section.Header>
      <VolumeList volumes={volumes} />
    </Section.Root>
  );
}
