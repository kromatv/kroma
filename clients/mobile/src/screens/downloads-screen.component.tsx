import { Box, styles, useStyles } from '@kromatv/ui/kit';
import { FlatList } from 'react-native';
import { ClearWatchedAction } from '#mobile/components/clear-watched-action.component';
import { SavedRow } from '#mobile/components/downloads/saved-row.component';
import { StorageMeter } from '#mobile/components/downloads/storage-meter.component';
import { TransferRow } from '#mobile/components/downloads/transfer-row.component';
import { type Transfer, transfersOf } from '#mobile/components/downloads/transfers';
import { EmptyPage } from '#mobile/components/empty-page.component';
import { PageHeader } from '#mobile/components/page-header.component';
import { Screen } from '#mobile/components/ui';
import { type DownloadEntry, useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';

export default function DownloadsScreen() {
  const t = useT();
  const downloads = useDownloads();
  const { entries } = downloads;
  const transfers = transfersOf(downloads);

  return (
    <Screen padded={false}>
      <PageHeader title={t('offline.downloads')} right={<ClearWatchedAction />} />
      {entries.length + transfers.length > 0 ? (
        <DownloadList entries={entries} transfers={transfers} />
      ) : (
        <EmptyPage icon="download" title={t('offline.downloads')} hint={t('offline.empty')} />
      )}
    </Screen>
  );
}

function DownloadList({
  entries,
  transfers,
}: Readonly<{ entries: DownloadEntry[]; transfers: Transfer[] }>) {
  const s = useStyles(sDefinition);
  const unfinished = transfers.map((transfer) => (
    <TransferRow key={transfer.item.id} transfer={transfer} />
  ));

  return (
    <FlatList
      data={entries}
      keyExtractor={(entry) => entry.itemId}
      renderItem={({ item }) => <SavedRow entry={item} />}
      contentContainerStyle={s.list}
      ListHeaderComponent={
        unfinished.length > 0 ? <Box style={s.transfers}>{unfinished}</Box> : null
      }
      ListFooterComponent={<StorageMeter />}
    />
  );
}

const sDefinition = styles({
  list: { gap: 4, px: spacing.md, pb: spacing.xl, ...boxed(contentWidth.reading) },
  transfers: { gap: 4, mb: spacing.sm },
});
