import { apiErrorText } from '@kromatv/client';
import type { MonitoredSummary } from '@kromatv/client/monitoring';
import type { RequestKind, RequestLedgerView } from '@kromatv/client/requests';
import { Denied, ModuleSlot, useCap } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  Callout,
  CardSkeleton,
  Disclosure,
  PageHeader,
  Section,
  Surface,
} from '@kromatv/ui/kit';
import { AdminLink } from '#admin/shared/platform/admin-platform';
import { MonitoringDetailSkeleton } from '#admin/features/monitoring/monitoring-detail-skeleton.component';
import { MonitoringHero } from '#admin/features/monitoring/monitoring-hero.component';
import {
  MonitoringNotice,
  type MonitoringNoticeState,
  useMonitoringNotice,
} from '#admin/features/monitoring/monitoring-notice.component';
import { SeasonList } from '#admin/features/monitoring/monitoring-seasons.component';
import { useBackLink } from '#admin/shared/platform/use-back-link.hook';
import { MonitoringSettings } from '#admin/features/monitoring/monitoring-settings.component';
import {
  useDetailActions,
  useDetailTitle,
  useEpisodeSaid,
} from '#admin/features/monitoring/use-monitoring-detail.hook';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

const SECTION_GAP = 28;

interface DetailProps {
  kind: RequestKind;
  tmdbId: number;
}

function NoAcquisition() {
  const t = useT();
  return (
    <Surface radius="xl" pad="none" px={28}>
      <EmptyNote
        layout="fill"
        icon="adjustments"
        title="monitoring.acquisitionUnavailable"
        hint="monitoring.acquisitionUnavailableHint"
      >
        <AdminLink to="/admin/modules">
          <Button variant="glass" size="sm" icon="apps" label={t('admin.navModules')} />
        </AdminLink>
      </EmptyNote>
    </Surface>
  );
}

function DetailHeader({ failure }: Readonly<{ failure: unknown }>) {
  const t = useT();
  const back = useBackLink({ to: '/admin/monitoring', label: t('monitoring.title') });
  if (!back && !failure) {
    return null;
  }
  return (
    <Box mb={24}>
      {back ? <PageHeader.Root>{back}</PageHeader.Root> : null}
      {failure ? (
        <Box mb={16}>
          <Callout.Root tone="danger">
            <Callout.Title>{t('monitoring.ledgerFailed')}</Callout.Title>
            <Callout.Detail>{apiErrorText(failure, '')}</Callout.Detail>
          </Callout.Root>
        </Box>
      ) : null}
    </Box>
  );
}

interface SeasonsProps {
  tmdbId: number;
  title: string;
  ledger: RequestLedgerView;
  followed: boolean;
  say: MonitoringNoticeState['say'];
}

function DetailSeasons({ tmdbId, title, ledger, followed, say }: Readonly<SeasonsProps>) {
  const t = useT();
  const episodes = useEpisodeSaid({ tmdbId, say });
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{t('monitoring.seasons')}</Section.Title>
      </Section.Header>
      <SeasonList
        tmdbId={tmdbId}
        title={title}
        poster={ledger.posterUrl}
        seasons={ledger.seasons}
        today={ledger.today}
        followed={followed}
        isSaving={episodes.isSaving}
        onToggle={episodes.set}
      />
    </Section.Root>
  );
}

type DetailActions = ReturnType<typeof useDetailActions>;

interface SettingsProps {
  kind: RequestKind;
  monitored: MonitoredSummary | null;
  actions: DetailActions;
}

function DetailSettings({ kind, monitored, actions }: Readonly<SettingsProps>) {
  const t = useT();
  return (
    <Disclosure.Root>
      <Disclosure.Trigger>{t('monitoring.settingsTitle')}</Disclosure.Trigger>
      <Disclosure.Panel>
        <MonitoringSettings
          kind={kind}
          monitored={monitored}
          busy={actions.busy}
          onMonitor={actions.monitor}
        />
      </Disclosure.Panel>
    </Disclosure.Root>
  );
}

interface HeroProps {
  ledger: RequestLedgerView;
  monitored: MonitoredSummary | null;
  actions: DetailActions;
}

function DetailHero({ ledger, monitored, actions }: Readonly<HeroProps>) {
  return (
    <MonitoringHero
      ledger={ledger}
      monitored={monitored}
      busy={actions.busy}
      onFollow={() => actions.monitor({})}
      onSearch={actions.search}
      onUnfollow={actions.unmonitor}
    />
  );
}

interface SlotProps extends DetailProps {
  title: string;
  monitored: boolean;
}

function DetailSlot(props: Readonly<SlotProps>) {
  return (
    <ModuleSlot
      name="monitoring.detail"
      {...props}
      fallback={<NoAcquisition />}
      placeholder={<CardSkeleton fields={3} />}
    />
  );
}

function MonitoringDetail({ kind, tmdbId }: Readonly<DetailProps>) {
  const { notice, on, say } = useMonitoringNotice();
  const { ledger, monitored, title, loading, failure } = useDetailTitle({ kind, tmdbId });
  const followed = monitored !== null;
  const actions = useDetailActions({ kind, tmdbId, title, followed, say });
  if (loading) {
    return <MonitoringDetailSkeleton />;
  }
  const seasons = kind === 'show' ? ledger.data : undefined;
  const shown = { tmdbId, title, followed, say };
  return (
    <>
      <DetailHeader failure={failure} />
      <Box gap={SECTION_GAP}>
        {ledger.data ? (
          <DetailHero ledger={ledger.data} monitored={monitored} actions={actions} />
        ) : null}
        <DetailSettings kind={kind} monitored={monitored} actions={actions} />
        {seasons ? <DetailSeasons {...shown} ledger={seasons} /> : null}
        <DetailSlot kind={kind} tmdbId={tmdbId} title={title} monitored={followed} />
      </Box>
      <MonitoringNotice notice={notice} on={on} />
    </>
  );
}

/** One title as the library follows it: its state, its settings, every
 *  season and episode of a show, and what the acquisition module offers. */
export function MonitoringDetailScreen(props: Readonly<DetailProps>) {
  return useCap('library.manage') ? <MonitoringDetail {...props} /> : <Denied />;
}
