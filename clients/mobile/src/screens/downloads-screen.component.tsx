import { Box, styles, useStyles } from '@kromatv/ui/kit';
import type { ReactElement } from 'react';
import { FlatList } from 'react-native';
import { ClearWatchedAction } from '#mobile/components/clear-watched-action.component';
import { SavedRow } from '#mobile/components/downloads/saved-row.component';
import { StorageMeter } from '#mobile/components/downloads/storage-meter.component';
import { TransferRow } from '#mobile/components/downloads/transfer-row.component';
import { transfersOf } from '#mobile/components/downloads/transfers';
import { WaitingRow } from '#mobile/components/downloads/waiting-row.component';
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
  const { entries, waiting } = downloads;
  const unfinished = [
    ...transfersOf(downloads).map((transfer) => (
      <TransferRow key={transfer.item.id} transfer={transfer} />
    )),
    ...waiting.map(({ item }) => <WaitingRow key={item.id} item={item} />),
  ];

  return (
    <Screen padded={false}>
      <PageHeader title={t('offline.downloads')} right={<ClearWatchedAction />} />
      {entries.length + unfinished.length > 0 ? (
        <DownloadList entries={entries} unfinished={unfinished} />
      ) : (
        <EmptyPage icon="download" title={t('offline.downloads')} hint={t('offline.empty')} />
      )}
    </Screen>
  );
}

function DownloadList({
  entries,
  unfinished,
}: Readonly<{ entries: DownloadEntry[]; unfinished: ReactElement[] }>) {
  const s = useStyles(sDefinition);

  return (
    <FlatList
      data={entries}
      keyExtractor={(entry) => entry.itemId}
      renderItem={({ item }) => <SavedRow entry={item} />}
      contentContainerStyle={s.list}
      ListHeaderComponent={
        unfinished.length > 0 ? <Box style={s.unfinished}>{unfinished}</Box> : null
      }
      ListFooterComponent={<StorageMeter />}
    />
  );
}

const sDefinition = styles({
  list: { gap: 4, px: spacing.md, pb: spacing.xl, ...boxed(contentWidth.reading) },
  unfinished: { gap: 4, mb: spacing.sm },
});
