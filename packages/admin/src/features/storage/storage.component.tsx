import type { CacheInfo, StorageInfo } from '@kromatv/client/admin';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useFormat, useT } from '@kromatv/ui';
import { Box, PageHeader, Section } from '@kromatv/ui/kit';
import { useCacheLimitName } from '#admin/features/storage/cache-limit-name.hook';
import { type Stat, StatGrid } from '#admin/shared/stats/stat-grid.component';
import { CacheMaintenance } from '#admin/features/storage/storage-maintenance.component';
import { EMPTY_CACHE, percentUsed } from '#admin/features/storage/storage-usage';
import { StorageVolumes } from '#admin/features/storage/storage-volume.component';

const POLL_MS = 10000;

function useTotals(info: StorageInfo | null): Stat[] {
  const fmt = useFormat();
  return [
    { labelKey: 'admin.totalCapacity', value: fmt.bytes(info?.totalBytes ?? 0) },
    {
      labelKey: 'admin.used',
      value: fmt.bytes(info?.usedBytes ?? 0),
      unit: `${percentUsed(info)}%`,
      color: 'accent',
    },
    { labelKey: 'admin.available', value: fmt.bytes(info?.availableBytes ?? 0), color: 'success' },
  ];
}

function useCacheStats(cache: CacheInfo): Stat[] {
  const t = useT();
  const fmt = useFormat();
  const limitName = useCacheLimitName();
  const { enrichedItems: movies, enrichedShows: shows } = cache;
  return [
    {
      labelKey: 'admin.transcodeCacheSize',
      value: fmt.bytes(cache.transcodeBytes),
      unit: t('admin.transcodeCacheBudget', { limit: limitName(cache.transcodeLimit) }),
      color: 'accent',
    },
    {
      labelKey: 'admin.cachedImages',
      value: cache.imagesCount.toLocaleString(),
      unit: fmt.bytes(cache.imagesBytes),
      color: 'accent',
    },
    {
      labelKey: 'admin.enrichedTitles',
      value: (movies + shows).toLocaleString(),
      unit: t('admin.enrichedBreakdown', { movies, shows }),
      color: 'success',
    },
    { labelKey: 'admin.cacheEmbeddings', value: cache.embeddings.toLocaleString() },
  ];
}

function CacheContent({ cache }: Readonly<{ cache: CacheInfo }>) {
  const t = useT();
  const stats = useCacheStats(cache);
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.cacheContent')}</Section.Title>
      </Section.Header>
      <StatGrid stats={stats} />
    </Section.Root>
  );
}

/** The server's disks, what its caches hold, and the limits and buttons
 *  that keep them in check. */
export function StorageScreen() {
  const t = useT();
  const { client } = useAdminHost();
  const { data, reload } = usePoll(['admin', 'storage'], () => client.admin.storage(), POLL_MS);
  const totals = useTotals(data);
  const cache = data?.cache ?? EMPTY_CACHE;
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.storageTitle')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.storageSub')}</PageHeader.Subtitle>
      </PageHeader.Root>
      <Box mt={24}>
        <StatGrid stats={totals} />
      </Box>
      <StorageVolumes volumes={data?.volumes ?? null} />
      <CacheContent cache={cache} />
      <CacheMaintenance cache={cache} reload={reload} />
    </>
  );
}
