import { Box, ListRow, styles } from '@kromatv/ui/kit';
import type { ReactElement } from 'react';
import { FlatList, ScrollView } from 'react-native';
import { useClearWatchedAction } from '#mobile/components/clear-watched-action.hook';
import { AheadLine } from '#mobile/components/downloads/ahead-line.component';
import { SavedRow } from '#mobile/components/downloads/saved-row.component';
import { StorageMeter } from '#mobile/components/downloads/storage-meter.component';
import { TransferRow } from '#mobile/components/downloads/transfer-row.component';
import { transfersOf } from '#mobile/components/downloads/transfers';
import { WaitingRow } from '#mobile/components/downloads/waiting-row.component';
import { EmptyPage } from '#mobile/components/empty-page.component';
import { PageKromie } from '#mobile/components/kromie/page-kromie.component';
import { PageHeader } from '#mobile/components/page-header.component';
import { Screen } from '#mobile/components/ui';
import { type DownloadEntry, useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';
import { useUnderBar } from '#mobile/lib/bar-room.hook';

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
  const any = entries.length + unfinished.length > 0;

  return (
    <Screen padded={false} scrolls>
      <PageHeader title={t('offline.downloads')} action={useClearWatchedAction()} />
      {any ? <DownloadList entries={entries} unfinished={unfinished} /> : <NoDownloads />}
    </Screen>
  );
}

function NoDownloads() {
  const t = useT();
  return (
    <ScrollView {...useUnderBar()} contentContainerStyle={s.none}>
      <Box style={s.head}>
        <Ahead />
      </Box>
      <EmptyPage
        art={<PageKromie scene="holiday" />}
        title={t('offline.empty')}
        hint={t('offline.emptyHint')}
      />
    </ScrollView>
  );
}

function Ahead() {
  return (
    <ListRow.Group>
      <AheadLine />
    </ListRow.Group>
  );
}

function DownloadList({
  entries,
  unfinished,
}: Readonly<{ entries: DownloadEntry[]; unfinished: ReactElement[] }>) {
  return (
    <FlatList
      {...useUnderBar()}
      data={entries}
      keyExtractor={(entry) => entry.itemId}
      renderItem={({ item }) => <SavedRow entry={item} />}
      contentContainerStyle={s.list}
      ListHeaderComponent={
        <Box style={s.before}>
          <Ahead />
          {unfinished.length > 0 ? <Box style={s.unfinished}>{unfinished}</Box> : null}
        </Box>
      }
      ListFooterComponent={<StorageMeter />}
    />
  );
}

const s = styles({
  none: { grow: 1, pb: spacing.xl },
  list: { gap: 4, px: spacing.md, pb: spacing.xl, ...boxed(contentWidth.reading) },
  head: { px: spacing.md, ...boxed(contentWidth.reading) },
  before: { gap: spacing.md, mb: spacing.sm },
  unfinished: { gap: 4 },
});
