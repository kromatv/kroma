import type { Volume } from '@kromatv/client/admin';
import { SettingLine, TABULAR } from '@kromatv/module-sdk';
import { useFormat, useT } from '@kromatv/ui';
import {
  Box,
  Icon,
  ListRow,
  Progress,
  Row,
  Section,
  Surface,
  Text,
  useBreakpoint,
} from '@kromatv/ui/kit';
import { percentUsed } from '#admin/features/storage/storage-usage';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

const NEAR_FULL = 80;

function VolumeName({ volume }: Readonly<{ volume: Volume }>) {
  return (
    <Row align="center" gap={14} minW={0} shrink={1}>
      <Box w={40} h={40} shrink={0} center radius="xs" bg="accentSoft">
        <Icon name="database" size={20} thickness={1.8} color="accent" />
      </Box>
      <Box minW={0} shrink={1}>
        <Text variant="cardTitle" lines={1}>
          {volume.name || volume.mount}
        </Text>
        <Text variant="meta" color="text/45" lines={2}>
          {volume.mount} · {volume.fs}
        </Text>
      </Box>
    </Row>
  );
}

function VolumeFigures({ volume, pct }: Readonly<{ volume: Volume; pct: number }>) {
  const t = useT();
  const fmt = useFormat();
  return (
    <Row align="center" justify="space-between" gap={12} wrap>
      <Text variant="label" style={TABULAR}>
        {fmt.bytes(volume.usedBytes)}{' '}
        <Text variant="label" color="text/40">
          / {fmt.bytes(volume.totalBytes)}
        </Text>
      </Text>
      <Text variant="meta" color={pct >= NEAR_FULL ? 'danger' : 'accent'}>
        {t('admin.pctUsed', { pct })}
      </Text>
    </Row>
  );
}

function VolumeBar({ pct }: Readonly<{ pct: number }>) {
  const color = pct >= NEAR_FULL ? 'danger' : 'accent';
  return <Progress value={pct / 100} color={color} thickness={9} rounded />;
}

function VolumeCard({ volume }: Readonly<{ volume: Volume }>) {
  const pct = percentUsed(volume);
  return (
    <Surface elevated pad="none" border="border" px={22} py={18} gap={12}>
      <VolumeName volume={volume} />
      <VolumeBar pct={pct} />
      <VolumeFigures volume={volume} pct={pct} />
    </Surface>
  );
}

function VolumeLine({ volume }: Readonly<{ volume: Volume }>) {
  const fmt = useFormat();
  const pct = percentUsed(volume);
  const fill = `${fmt.bytes(volume.usedBytes)} / ${fmt.bytes(volume.totalBytes)}`;
  return (
    <SettingLine
      label={volume.name || volume.mount}
      hint={`${volume.mount} · ${volume.fs}`}
      note={
        <Box mt={8}>
          <VolumeBar pct={pct} />
        </Box>
      }
    >
      <Text color="textMuted" style={TABULAR}>
        {fill}
      </Text>
    </SettingLine>
  );
}

function VolumeList({ volumes }: Readonly<{ volumes: readonly Volume[] }>) {
  const phone = useBreakpoint() === 'base';
  if (volumes.length === 0) {
    return <EmptyNote icon="database" title="admin.noVolumes" />;
  }
  if (phone) {
    return (
      <ListRow.Group>
        {volumes.map((volume) => (
          <VolumeLine key={volume.mount} volume={volume} />
        ))}
      </ListRow.Group>
    );
  }
  return (
    <Box gap={14}>
      {volumes.map((volume) => (
        <VolumeCard key={volume.mount} volume={volume} />
      ))}
    </Box>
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
