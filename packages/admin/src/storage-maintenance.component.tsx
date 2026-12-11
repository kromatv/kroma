import type { CacheInfo } from '@kromatv/client/admin';
import { useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useFormat, useT } from '@kromatv/ui';
import { Box, Button, Divider, Section, Surface, Text, useConfirm } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { CacheLimitSelect } from '#admin/cache-limit-select.component';

const IMAGE_CACHE_SIZES = ['40 Go', '80 Go', '120 Go', '256 Go'];
const TRANSCODE_CACHE_SIZES = ['10 Go', '20 Go', '50 Go', '100 Go'];

interface MaintenanceProps {
  cache: CacheInfo;
  reload: () => Promise<void>;
}

interface DangerAction {
  title: string;
  desc: string;
  label: string;
  busyLabel: string;
  ask?: () => Promise<boolean>;
  act: () => Promise<void>;
}

function MaintRow({
  title,
  desc,
  children,
}: Readonly<{ title: string; desc: string; children: ReactNode }>) {
  return (
    <Box
      row={{ base: false, md: true }}
      align={{ base: 'flex-start', md: 'center' }}
      gap={{ base: 12, md: 20 }}
      px={22}
      py={16}
    >
      <Box grow={1} shrink={1} minW={0} gap={3}>
        <Text variant="label">{title}</Text>
        <Text variant="meta" color="textDim">
          {desc}
        </Text>
      </Box>
      {children}
    </Box>
  );
}

function DangerRow({ action }: Readonly<{ action: DangerAction }>) {
  const { busy, run } = useAsyncAction();
  const press = async () => {
    if (action.ask && !(await action.ask())) {
      return;
    }
    await run(action.act);
  };
  return (
    <MaintRow title={action.title} desc={action.desc}>
      <Button
        variant="danger"
        size="sm"
        label={busy ? action.busyLabel : action.label}
        loading={busy}
        onPress={() => void press()}
      />
    </MaintRow>
  );
}

function useAskReset(): () => Promise<boolean> {
  const t = useT();
  const confirm = useConfirm();
  return () =>
    confirm({
      title: t('admin.resetMetadata'),
      message: t('admin.resetMetadataConfirm'),
      confirmLabel: t('admin.resetMetadataBtn'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
}

function useDangerActions({ cache, reload }: MaintenanceProps): DangerAction[] {
  const t = useT();
  const fmt = useFormat();
  const { client } = useAdminHost();
  const askReset = useAskReset();
  const clear: DangerAction = {
    title: t('admin.clearCache'),
    desc: t('admin.clearCacheDesc', { size: fmt.bytes(cache.bytes) }),
    label: t('admin.clearNow'),
    busyLabel: t('admin.clearing'),
    act: () => client.admin.clearCache().then(reload),
  };
  const reset: DangerAction = {
    title: t('admin.resetMetadata'),
    desc: t('admin.resetMetadataDesc'),
    label: t('admin.resetMetadataBtn'),
    busyLabel: t('admin.resetting'),
    ask: askReset,
    act: () => client.admin.resetMetadata().then(reload),
  };
  return [clear, reset];
}

interface Limit {
  field: string;
  title: string;
  desc: string;
  value: string;
  sizes: readonly string[];
}

function useLimits(cache: CacheInfo): Limit[] {
  const t = useT();
  return [
    {
      field: 'cacheLimit',
      title: t('admin.cacheLimit'),
      desc: t('admin.cacheLimitDesc'),
      value: cache.limit,
      sizes: IMAGE_CACHE_SIZES,
    },
    {
      field: 'transcodeCacheLimit',
      title: t('admin.transcodeCacheLimit'),
      desc: t('admin.transcodeCacheLimitDesc'),
      value: cache.transcodeLimit,
      sizes: TRANSCODE_CACHE_SIZES,
    },
  ];
}

function LimitRow({ limit, reload }: Readonly<{ limit: Limit; reload: () => Promise<void> }>) {
  const { client } = useAdminHost();
  const save = (next: string) =>
    void client.admin.updateSettings({ [limit.field]: next }).then(reload);
  return (
    <MaintRow title={limit.title} desc={limit.desc}>
      <CacheLimitSelect
        label={limit.title}
        value={limit.value}
        sizes={limit.sizes}
        onChange={save}
      />
    </MaintRow>
  );
}

function CacheFolder({ dir }: Readonly<{ dir: string }>) {
  const t = useT();
  return (
    <MaintRow title={t('admin.transcodeCacheFolder')} desc={t('admin.transcodeCacheFolderDesc')}>
      <Box radius="xs" border="borderStrong" bg="surface2" px={12} py={8}>
        <Text variant="meta">{dir}</Text>
      </Box>
    </MaintRow>
  );
}

/** Where the server keeps its caches, how big each may grow, and the two
 *  buttons that empty them. */
export function CacheMaintenance({ cache, reload }: Readonly<MaintenanceProps>) {
  const t = useT();
  const limits = useLimits(cache);
  const actions = useDangerActions({ cache, reload });
  const rows = [
    <CacheFolder key="folder" dir={cache.dir} />,
    ...limits.map((limit) => <LimitRow key={limit.field} limit={limit} reload={reload} />),
    ...actions.map((action) => <DangerRow key={action.title} action={action} />),
  ];
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.cacheMaintenance')}</Section.Title>
      </Section.Header>
      <Surface elevated pad="none" border="border" overflow="hidden">
        {rows.map((row, i) => (
          <Box key={row.key}>
            {i > 0 ? <Divider spacing={0} /> : null}
            {row}
          </Box>
        ))}
      </Surface>
    </Section.Root>
  );
}
