import { Denied, ModuleFailed, ModuleLoading, useCap, usePoll } from '@kromatv/module-sdk';
import { useTorrentsApi } from './api.hook';
import { ContentsModal } from './contents-modal.component';
import { DownloadClientsSection } from './download-clients.component';
import { DownloadQueue } from './download-queue.component';
import type { LiveDl } from './download-state';
import { DownloadsBulkActions } from './downloads-bulk-actions.component';
import { DownloadFilters } from './downloads-filters.component';
import { DownloadsHeader } from './downloads-header.component';
import { DownloadsPager } from './downloads-pager.component';
import { DownloadStats } from './downloads-stats.component';
import { DownloadsVpnBanner } from './downloads-vpn-banner.component';
import { LinkModal } from './link-modal.component';
import { RemoveDownloadDialog } from './remove-download-dialog.component';
import type { DownloadStatsView, DownloadsView } from './schemas';
import { useDownloadActions } from './use-download-actions.hook';
import { useDownloadsFeed } from './use-downloads-feed.hook';
import { type DownloadsSearch, useDownloadsQuery } from './use-downloads-query.hook';
import { useDownloadsTable } from './use-downloads-table.hook';

const CLIENTS_POLL_MS = 60000;

/** The Downloads module page (`/admin/downloads`): the live download queue,
 *  VPN status banner, aggregate stats, and the download-clients section. Default
 *  export so the module runtime can `React.lazy` it into its own chunk. */
export default function DownloadsPage() {
  const canSettings = useCap('settings.manage');
  const canQueue = useCap('requests.manage') || canSettings;
  const asked = useDownloadsQuery();
  const { shown, failed, reload, live } = useDownloadsFeed(asked.query);

  if (!canQueue) {
    return <Denied />;
  }
  if (!shown) {
    return failed ? <ModuleFailed retry={reload} /> : <ModuleLoading />;
  }
  return (
    <>
      <DownloadsHeader onChanged={reload} />
      {shown.vpn ? <DownloadsVpnBanner vpn={shown.vpn} /> : null}
      <DownloadStats stats={shown.stats} />
      <Filters asked={asked} stats={shown.stats} />
      <Queue asked={asked} shown={shown} live={live} reload={reload} />
      {canSettings ? <DownloadClientsSection /> : null}
      <ContentsModal />
      <LinkModal />
    </>
  );
}

function Filters({ asked, stats }: Readonly<{ asked: DownloadsSearch; stats: DownloadStatsView }>) {
  const torrents = useTorrentsApi();
  const { data } = usePoll(
    ['admin', 'downloads', 'clients'],
    () => torrents.clients(),
    CLIENTS_POLL_MS,
  );
  return (
    <DownloadFilters
      query={asked.query}
      onQueryChange={asked.setQuery}
      search={asked.search}
      onSearchChange={asked.setSearch}
      stats={stats}
      clients={data?.clients ?? []}
    />
  );
}

interface QueueProps {
  asked: DownloadsSearch;
  shown: DownloadsView;
  live: Readonly<Record<string, LiveDl>>;
  reload: () => Promise<void>;
}

function Queue({ asked, shown, live, reload }: Readonly<QueueProps>) {
  const { downloads, page, stats } = shown;
  const queue = useDownloadsTable({
    downloads,
    page,
    query: asked.query,
    onQueryChange: asked.setQuery,
  });
  const { busy, handlersFor, bulk, removing, remove, cancelRemoval } = useDownloadActions(reload);
  return (
    <>
      {stats.active > 0 ? <DownloadsBulkActions busy={busy} {...bulk} /> : null}
      <DownloadQueue queue={queue} live={live} busy={busy} handlersFor={handlersFor} />
      {page.total > 0 ? <DownloadsPager at={page} table={queue.table} /> : null}
      {removing ? (
        <RemoveDownloadDialog
          dl={removing}
          busy={busy}
          onCancel={cancelRemoval}
          onConfirm={(options) => remove(removing, options)}
        />
      ) : null}
    </>
  );
}
