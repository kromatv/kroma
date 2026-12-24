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
  PanelFilters,
  useChoice,
  useKindOptions,
  useRangeOptions,
  WATCH_KINDS,
  WATCH_RANGES,
} from '#admin/features/dashboard/dashboard-filters';
import { kindTotals } from '#admin/features/dashboard/dashboard-kind-totals';
import { ConsoleFilters } from '#admin/shared/console/console-filters.component';
import { firstRead, Polled } from '#admin/shared/page/poll-status.component';

const POLL_MS = 60000;

function History({ stats }: Readonly<{ stats: HistoryStats }>) {
  const t = useT();
  const fmt = useFormat();
  const hours = kindTotals(stats.totals, stats.totalFilmsMs, stats.totalTvMs);
  const totals = WATCH_KINDS.map((kind) => `${t(kindLabelKey(kind))} ${fmt.hours(hours[kind])}`);
  return (
    <HistoryBars
      buckets={stats.buckets}
      label={t('admin.playHistory')}
      footer={t('admin.historyTotals', { totals: totals.join(' · ') })}
    />
  );
}

export function PlaybackSection() {
  const t = useT();
  const { client } = useAdminHost();

  const range = useChoice(useRangeOptions(WATCH_RANGES), '30d');
  const kind = useChoice(useKindOptions(), ANY_KIND);
  const account = useChoice(useAccountOptions(), EVERYONE);

  const days = daysOf(range.value);
  const who = account.value === EVERYONE ? undefined : account.value;
  const what = kind.value === ANY_KIND ? undefined : kind.value;
  const poll = usePoll(
    ['admin', 'playHistory', days, kind.value, account.value],
    () => client.admin.history({ days, kind: what, user: who }),
    POLL_MS,
  );

  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.playHistory')}</Section.Title>
        <Section.Actions>
          <PanelFilters range={range} others={[kind, account]}>
            <ConsoleFilters.Item label={t('admin.colType')}>
              <FilterSelect label={t('admin.colType')} choice={kind} />
            </ConsoleFilters.Item>
            <ConsoleFilters.Item label={t('admin.colUser')}>
              <FilterSelect label={t('admin.colUser')} choice={account} />
            </ConsoleFilters.Item>
          </PanelFilters>
        </Section.Actions>
      </Section.Header>
      <Polled poll={firstRead(poll)} rows={4}>
        {(stats) => <History stats={stats} />}
      </Polled>
      <Row justify="flex-end" mt={14}>
        <AdminLink to="/admin/history" search={{ range: range.value, user: who }}>
          <Button variant="ghost" icon="arrow-right" label={t('admin.viewFullHistory')} />
        </AdminLink>
      </Row>
    </Section.Root>
  );
}
