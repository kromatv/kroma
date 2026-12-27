import { Box, ListRow, Section, styles } from '@kromatv/ui/kit';
import { FlatList, ScrollView } from 'react-native';
import { useClearWatchedAction } from '#mobile/components/clear-watched-action.hook';
import { AheadLine } from '#mobile/components/downloads/ahead-line.component';
import { SavedShelf } from '#mobile/components/downloads/saved-shelf.component';
import { shelvesOf } from '#mobile/components/downloads/shelves';
import { StorageSection } from '#mobile/components/downloads/storage-section.component';
import { transfersOf } from '#mobile/components/downloads/transfers';
import { UnderWay } from '#mobile/components/downloads/under-way.component';
import { EmptyPage } from '#mobile/components/empty-page.component';
import { PageKromie } from '#mobile/components/kromie/page-kromie.component';
import { PageHeader } from '#mobile/components/page-header.component';
import { Screen } from '#mobile/components/ui';
import { type DownloadEntry, useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';
import { useFilledPage, useUnderBar } from '#mobile/lib/bar-room.hook';

export default function DownloadsScreen() {
  const t = useT();
  const downloads = useDownloads();
  const { entries, waiting } = downloads;
  const any = entries.length + waiting.length + transfersOf(downloads).length > 0;

  return (
    <Screen padded={false} scrolls>
      <PageHeader title={t('offline.downloads')} action={useClearWatchedAction()} />
      {any ? <DownloadList entries={entries} /> : <NoDownloads />}
    </Screen>
  );
}

function NoDownloads() {
  const t = useT();
  return (
    <ScrollView
      {...useUnderBar()}
      contentInsetAdjustmentBehavior="always"
      alwaysBounceVertical={false}
      contentContainerStyle={[useFilledPage(), s.none]}
    >
      <Box style={s.head}>
        <ListRow.Group>
          <AheadLine />
        </ListRow.Group>
      </Box>
      <EmptyPage
        art={<PageKromie scene="holiday" />}
        title={t('offline.empty')}
        hint={t('offline.emptyHint')}
      />
    </ScrollView>
  );
}

function DownloadList({ entries }: Readonly<{ entries: DownloadEntry[] }>) {
  const t = useT();
  return (
    <FlatList
      {...useUnderBar()}
      data={shelvesOf(entries)}
      keyExtractor={(shelf) => shelf.key}
      renderItem={({ item }) => <SavedShelf shelf={item} />}
      contentContainerStyle={s.list}
      ListHeaderComponent={
        <Box style={s.before}>
          <UnderWay />
          {entries.length > 0 ? (
            <Section.Header>
              <Section.Title>{t('offline.onDevice')}</Section.Title>
            </Section.Header>
          ) : null}
        </Box>
      }
      ListFooterComponent={<StorageSection />}
      ListFooterComponentStyle={s.after}
    />
  );
}

const s = styles({
  none: { pb: spacing.xl },
  list: { gap: 12, px: spacing.md, pb: spacing.xl, ...boxed(contentWidth.reading) },
  head: { px: spacing.md, ...boxed(contentWidth.reading) },
  before: { gap: 28 },
  after: { mt: spacing.md },
});
