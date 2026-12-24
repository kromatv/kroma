import type { KromaClient } from '@kromatv/client';
import type { MostWatchedColumn, MostWatchedEntry } from '@kromatv/client/admin';
import { posterColors } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Box,
  Focusable,
  Grid,
  Img,
  MEMBER_INSET,
  RingScope,
  Section,
  styles,
  Surface,
  Text,
  tintGradient,
  useStyles,
} from '@kromatv/ui/kit';
import { ScrollView } from 'react-native';
import { AdminLink } from '#admin/shared/platform/admin-platform';
import { useAccountOptions } from '#admin/features/dashboard/dashboard-accounts.hook';
import {
  daysOf,
  EVERYONE,
  FilterSelect,
  kindLabelKey,
  PanelFilters,
  useChoice,
  useRangeOptions,
  WATCH_RANGES,
} from '#admin/features/dashboard/dashboard-filters';
import { ConsoleFilters } from '#admin/shared/console/console-filters.component';
import { firstRead, Polled } from '#admin/shared/page/poll-status.component';
import { Pill } from '#admin/shared/pills/pill.component';

const POLL_MS = 60000;

const HEAD_HEIGHT = 128;
const HEAD_CROP = '50% 30%';
const THUMB_WIDTH = 36;
const LIST_HEIGHT = 360;

function posterOf(client: KromaClient, entry: MostWatchedEntry, width?: number): string | null {
  return client.media.artwork.resolve(entry.posterUrl, width);
}

function viewersLabel(t: Translate, count: number): string {
  return t('admin.viewers', { count });
}

export function MostWatchedSection() {
  const t = useT();
  const { client } = useAdminHost();

  const range = useChoice(useRangeOptions(WATCH_RANGES), '30d');
  const account = useChoice(useAccountOptions(), EVERYONE);

  const poll = usePoll(
    ['admin', 'mostWatched', range.value, account.value],
    () =>
      client.admin.mostWatched({
        days: daysOf(range.value),
        user: account.value === EVERYONE ? undefined : account.value,
      }),
    POLL_MS,
  );

  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.mostWatched')}</Section.Title>
        <Section.Actions>
          <PanelFilters range={range} others={[account]}>
            <ConsoleFilters.Item label={t('admin.colUser')}>
              <FilterSelect label={t('admin.colUser')} choice={account} />
            </ConsoleFilters.Item>
          </PanelFilters>
        </Section.Actions>
      </Section.Header>
      <Polled poll={firstRead(poll)} rows={6}>
        {({ columns }) => (
          <Grid columns={2} gap={16}>
            {columns.map((column) => (
              <KindColumn key={column.kind} column={column} />
            ))}
          </Grid>
        )}
      </Polled>
    </Section.Root>
  );
}

function KindColumn({ column }: Readonly<{ column: MostWatchedColumn }>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const { client } = useAdminHost();
  const [top] = column.entries;
  return (
    <Surface elevated pad="none" radius="xl" border="border" overflow="hidden">
      <Box h={HEAD_HEIGHT} bg="surface2">
        <Img
          src={top ? posterOf(client, top) : null}
          background={tintGradient(posterColors(column.kind))}
          position={HEAD_CROP}
          fill
        />
        <Box absolute start={14} bottom={12}>
          <Pill ink="text" bg="overlay" variant="overline">
            {t(kindLabelKey(column.kind))}
          </Pill>
        </Box>
      </Box>
      {column.entries.length === 0 ? (
        <Text variant="meta" color="textDim" px={16} py={18}>
          {t('admin.mostWatchedEmpty')}
        </Text>
      ) : (
        <RingScope placement="inside" corner="xl">
          <ScrollView style={s.list} contentContainerStyle={s.listInset}>
            {column.entries.map((entry) => (
              <EntryRow key={entry.itemId} entry={entry} />
            ))}
          </ScrollView>
        </RingScope>
      )}
    </Surface>
  );
}

function EntryRow({ entry }: Readonly<{ entry: MostWatchedEntry }>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const { client } = useAdminHost();
  return (
    <AdminLink to="/admin/history" search={{ item: entry.itemId }}>
      <Focusable style={s.entry} label={entry.title}>
        <Box w={THUMB_WIDTH} aspect={2 / 3} radius="sm" overflow="hidden" shrink={0}>
          <Img
            src={posterOf(client, entry, THUMB_WIDTH)}
            background={tintGradient(posterColors(entry.title))}
            fill
          />
        </Box>
        <Box flex minW={0}>
          <Text variant="label" lines={1}>
            {entry.title}
          </Text>
          <Text variant="meta" color="textDim" lines={1}>
            {`${t('admin.plays', { count: entry.plays })} · ${viewersLabel(t, entry.viewers)}`}
          </Text>
        </Box>
      </Focusable>
    </AdminLink>
  );
}

const sDefinition = styles({
  entry: { row: true, align: 'center', gap: 12, px: 14, py: 10 },
  list: { maxH: LIST_HEIGHT },
  listInset: { p: MEMBER_INSET },
});
