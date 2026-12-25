import type { CacheInfo, StorageInfo } from '@kromatv/client/admin';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useFormat, useT } from '@kromatv/ui';
import { Box, PageHeader, Section } from '@kromatv/ui/kit';
import { useCacheLimitName } from '#admin/features/storage/cache-limit-name.hook';
import { type Stat, StatGrid } from '#admin/shared/stats/stat-grid.component';
import { CacheMaintenance } from '#admin/features/storage/storage-maintenance.component';
import { NOT_MEASURED, percentUsed } from '#admin/features/storage/storage-usage';
import { Polled } from '#admin/shared/page/poll-status.component';
import { StorageVolumes } from '#admin/features/storage/storage-volume.component';

const POLL_MS = 10000;

function useTotals(info: StorageInfo): Stat[] {
  const fmt = useFormat();
  return [
    { labelKey: 'admin.totalCapacity', value: fmt.bytes(info.totalBytes) },
    {
      labelKey: 'admin.used',
      value: fmt.bytes(info.usedBytes),
      unit: `${percentUsed(info)}%`,
      color: 'accent',
    },
    { labelKey: 'admin.available', value: fmt.bytes(info.availableBytes), color: 'success' },
  ];
}

function useImageStat({ imagesMeasured, imagesCount, imagesBytes }: CacheInfo): Stat {
  const t = useT();
  const fmt = useFormat();
  return {
    labelKey: 'admin.cachedImages',
    value: imagesMeasured ? imagesCount.toLocaleString() : NOT_MEASURED,
    unit: imagesMeasured ? fmt.bytes(imagesBytes) : t('common.loading'),
    color: 'accent',
  };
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
    useImageStat(cache),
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
  const { reload, ...poll } = usePoll(['admin', 'storage'], () => client.admin.storage(), POLL_MS);
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.storageTitle')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.storageSub')}</PageHeader.Subtitle>
      </PageHeader.Root>
      <Box mt={24}>
        <Polled poll={poll}>{(info) => <Usage info={info} reload={reload} />}</Polled>
      </Box>
    </>
  );
}

function Usage({ info, reload }: Readonly<{ info: StorageInfo; reload: () => Promise<void> }>) {
  const totals = useTotals(info);
  return (
    <>
      <StatGrid stats={totals} />
      <StorageVolumes volumes={info.volumes} />
      <CacheContent cache={info.cache} />
      <CacheMaintenance cache={info.cache} reload={reload} />
    </>
  );
}
