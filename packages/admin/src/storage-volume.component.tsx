import type { Volume } from '@kromatv/client/admin';
import { TABULAR } from '@kromatv/module-sdk';
import { useFormat, useT } from '@kromatv/ui';
import { Box, EmptyState, Icon, Progress, Row, Section, Surface, Text } from '@kromatv/ui/kit';
import { percentUsed } from '#admin/storage-usage';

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
        <Text variant="meta" color="text/45" lines={1}>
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
    <Box shrink={0} align="flex-end">
      <Text variant="label" style={TABULAR}>
        {fmt.bytes(volume.usedBytes)}{' '}
        <Text variant="label" color="text/40">
          / {fmt.bytes(volume.totalBytes)}
        </Text>
      </Text>
      <Text variant="meta" color={pct >= NEAR_FULL ? 'danger' : 'accent'}>
        {t('admin.pctUsed', { pct })}
      </Text>
    </Box>
  );
}

function VolumeCard({ volume }: Readonly<{ volume: Volume }>) {
  const pct = percentUsed(volume);
  return (
    <Surface elevated pad="none" border="border" px={22} py={18}>
      <Row align="center" justify="space-between" gap={16} mb={12}>
        <VolumeName volume={volume} />
        <VolumeFigures volume={volume} pct={pct} />
      </Row>
      <Progress
        value={pct / 100}
        color={pct >= NEAR_FULL ? 'danger' : 'accent'}
        thickness={9}
        rounded
      />
    </Surface>
  );
}

/** Every disk the server sees, with how full it is. */
export function StorageVolumes({ volumes }: Readonly<{ volumes: readonly Volume[] | null }>) {
  const t = useT();
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.volumes')}</Section.Title>
      </Section.Header>
      <Box gap={14}>
        {volumes?.map((volume) => (
          <VolumeCard key={volume.mount} volume={volume} />
        ))}
        {volumes?.length === 0 ? (
          <EmptyState.Root icon="database">
            <EmptyState.Title>{t('admin.noVolumes')}</EmptyState.Title>
          </EmptyState.Root>
        ) : null}
      </Box>
    </Section.Root>
  );
}
