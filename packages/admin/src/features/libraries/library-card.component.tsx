import type { AdminLibrary } from '@kromatv/client/library';
import { useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useFormat, useT } from '@kromatv/ui';
import {
  Box,
  Button,
  DataField,
  Divider,
  Icon,
  type IconName,
  Row,
  Surface,
  Text,
} from '@kromatv/ui/kit';
import { normalizeLibKind } from '#admin/features/libraries/library-kind';
import { useShownLongEnough } from '#admin/features/libraries/use-shown-long-enough.hook';
import { Pill } from '#admin/shared/pills/pill.component';

const SCAN_SHOWN_MS = 1200;

const ICONS: Readonly<Record<string, IconName>> = {
  film: 'movie',
  tv: 'device-tv',
  music: 'music',
  photo: 'photo',
};

const KIND_LABEL = {
  '': 'admin.typeAuto',
  movies: 'admin.typeMovies',
  shows: 'admin.typeShows',
  mixed: 'admin.typeMixed',
} as const;

function LibraryHead({ lib }: Readonly<{ lib: AdminLibrary }>) {
  const t = useT();
  return (
    <Row gap={14} px={20} py={18} bg="success/7">
      <Row center w={46} h={46} shrink={0} radius="sm" bg="success/16">
        <Icon name={ICONS[lib.kind] ?? 'movie'} size={22} thickness={1.8} color="success" />
      </Row>
      <Box flex minW={0}>
        <Text variant="h2">{lib.name}</Text>
        <Text variant="meta" color="textDim">
          {t(KIND_LABEL[normalizeLibKind(lib.kind)])} ·{' '}
          {t('admin.itemsCount', { count: lib.itemCount })}
        </Text>
      </Box>
      {lib.autoScan ? (
        <Pill ink="success" bg="success/13">
          {t('admin.autoScanBadge')}
        </Pill>
      ) : null}
    </Row>
  );
}

function LibraryFigures({ lib }: Readonly<{ lib: AdminLibrary }>) {
  const t = useT();
  const fmt = useFormat();
  const figures = [
    { label: t('admin.statSize'), value: fmt.bytes(lib.sizeBytes) },
    { label: t('admin.statLastScan'), value: fmt.elapsed(lib.lastScan) },
  ];
  return (
    <Row align="stretch">
      {figures.map((figure, i) => (
        <Row key={figure.label} flex align="stretch">
          {i > 0 ? <Divider vertical color="tint/5" /> : null}
          <Box flex px={20} py={14}>
            <DataField.Root size="sm">
              <DataField.Label>{figure.label}</DataField.Label>
              <DataField.Value>{figure.value}</DataField.Value>
            </DataField.Root>
          </Box>
        </Row>
      ))}
    </Row>
  );
}

function LibraryFolders({ folders }: Readonly<{ folders: readonly string[] }>) {
  const t = useT();
  return (
    <Box px={20} pt={14} pb={16} gap={6}>
      <Text variant="overline" color="textDim" mb={2}>
        {t('admin.scannedFolders')}
      </Text>
      {folders.map((path) => (
        <Row key={path} gap={8}>
          <Icon name="folder" size={15} thickness={1.8} color="success" />
          <Text variant="meta" color="textMuted" lines={1} shrink={1} minW={0}>
            {path}
          </Text>
        </Row>
      ))}
      {folders.length === 0 ? (
        <Text variant="meta" color="textDim">
          {t('admin.noFolders')}
        </Text>
      ) : null}
    </Box>
  );
}

function LibraryButtons({ lib, onManage }: Readonly<{ lib: AdminLibrary; onManage: () => void }>) {
  const t = useT();
  const { client } = useAdminHost();
  const { busy, run } = useAsyncAction();
  const shownLongEnough = useShownLongEnough(SCAN_SHOWN_MS);
  const scan = () =>
    void run(async () => {
      await Promise.all([client.library.scan(lib.id), shownLongEnough()]);
    });
  return (
    <Row gap={10} px={20} py={14}>
      <Button
        variant="glass"
        size="sm"
        icon="refresh"
        label={busy ? t('admin.scanning') : t('admin.scan')}
        onPress={scan}
        loading={busy}
      />
      <Button variant="glass" size="sm" label={t('common.manage')} onPress={onManage} />
    </Row>
  );
}

/** One library on the libraries page: its kind and size, when it was last
 *  scanned, the folders it reads, and its scan and manage buttons. */
export function LibraryCard({
  lib,
  onManage,
}: Readonly<{ lib: AdminLibrary; onManage: () => void }>) {
  return (
    <Surface elevated pad="none" radius="xl" border="border" overflow="hidden">
      <LibraryHead lib={lib} />
      <Divider color="tint/5" />
      <LibraryFigures lib={lib} />
      <Divider color="tint/5" />
      <LibraryFolders folders={lib.folders} />
      <Divider color="tint/5" />
      <LibraryButtons lib={lib} onManage={onManage} />
    </Surface>
  );
}
