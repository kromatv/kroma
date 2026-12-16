import type { HistoryStats } from '@kromatv/client/admin';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useFormat, useT } from '@kromatv/ui';
import { Button, Row, Section } from '@kromatv/ui/kit';
import { AdminLink } from '#admin/shared/platform/admin-platform';
import { HistoryBars } from '#admin/features/dashboard/charts.component';
import { useAccountOptions } from '#admin/features/dashboard/dashboard-accounts.hook';
import {
  ANY_KIND,
  daysOf,
  EVERYONE,
  FilterSelect,
  kindLabelKey,
  useChoice,
  useKindOptions,
  useRangeOptions,
  WATCH_KINDS,
  WATCH_RANGES,
} from '#admin/features/dashboard/dashboard-filters';
import { kindTotals } from '#admin/features/dashboard/dashboard-kind-totals';

const POLL_MS = 60000;

const totalsOf = (stats: HistoryStats | null) =>
  kindTotals(stats?.totals, stats?.totalFilmsMs ?? 0, stats?.totalTvMs ?? 0);

export function PlaybackSection() {
  const t = useT();
  const fmt = useFormat();
  const { client } = useAdminHost();

  const range = useChoice(useRangeOptions(WATCH_RANGES), '30d');
  const kind = useChoice(useKindOptions(), ANY_KIND);
  const account = useChoice(useAccountOptions(), EVERYONE);

  const days = daysOf(range.value);
  const who = account.value === EVERYONE ? undefined : account.value;
  const what = kind.value === ANY_KIND ? undefined : kind.value;
  const { data } = usePoll(
    ['admin', 'playHistory', days, kind.value, account.value],
    () => client.admin.history({ days, kind: what, user: who }),
    POLL_MS,
  );

  const totals = totalsOf(data);
  const footer = t('admin.historyTotals', {
    totals: WATCH_KINDS.map((one) => `${t(kindLabelKey(one))} ${fmt.hours(totals[one])}`).join(
      ' · ',
    ),
  });

  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.playHistory')}</Section.Title>
        <Section.Actions>
          <FilterSelect label={t('admin.colType')} choice={kind} />
          <FilterSelect label={t('admin.colUser')} choice={account} />
          <FilterSelect label={t('admin.playHistory')} choice={range} />
        </Section.Actions>
      </Section.Header>
      {data ? (
        <HistoryBars buckets={data.buckets} label={t('admin.playHistory')} footer={footer} />
      ) : null}
      <Row justify="flex-end" mt={14}>
        <AdminLink to="/admin/history" search={{ range: range.value, user: who }}>
          <Button variant="ghost" icon="arrow-right" label={t('admin.viewFullHistory')} />
        </AdminLink>
      </Row>
    </Section.Root>
  );
}
