import type { AdminUser, PlaybackSession } from '@kromatv/client/admin';
import { useAdminHost, useCap, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, EmptyState, Section, useBreakpoint } from '@kromatv/ui/kit';
import { type ReactNode, useMemo } from 'react';
import { ConsoleHeader } from '#admin/shared/console/console-header.component';
import { useAccountRoster } from '#admin/features/dashboard/dashboard-accounts.hook';
import { MissingCallout } from '#admin/features/dashboard/dashboard-library.component';
import {
  BandwidthSection,
  CpuSection,
  RamSection,
} from '#admin/features/dashboard/dashboard-metrics.component';
import { MostWatchedSection } from '#admin/features/dashboard/dashboard-most-watched.component';
import {
  NowPlayingCard,
  StopStreamModal,
} from '#admin/features/dashboard/dashboard-now-playing.component';
import { PlaybackSection } from '#admin/features/dashboard/dashboard-playback.component';
import { TopViewersSection } from '#admin/features/dashboard/dashboard-top-viewers.component';
import { TranscodingSection } from '#admin/features/dashboard/dashboard-transcoding.component';
import { UpdateCallout } from '#admin/features/dashboard/dashboard-update.component';
import { firstRead, Polled } from '#admin/shared/page/poll-status.component';
import { RealtimeBadge } from '#admin/shared/page/realtime-badge.component';
import { useAdmin } from '#admin/shared/platform/shell-context';

const SESSIONS_POLL_MS = 3000;
const TRANSCODES_POLL_MS = 3000;

/** The console's first page: who is watching, what the server is spending, and
 *  what was watched. `notice` is what the shell shows above the panels. */
export function DashboardScreen({ notice }: Readonly<{ notice?: ReactNode }>) {
  const { client } = useAdminHost();
  const canManageLibrary = useCap('library.manage');
  const canManageSettings = useCap('settings.manage');
  const transcodes = usePoll(
    ['admin', 'transcodes'],
    () => client.admin.transcodes(),
    TRANSCODES_POLL_MS,
  );

  return (
    <>
      <DashboardHeader />
      {notice}
      {canManageSettings ? <UpdateCallout /> : null}
      {canManageLibrary ? (
        <Box mt={24}>
          <MissingCallout />
        </Box>
      ) : null}
      <NowPlayingSection />
      <TranscodingSection poll={transcodes} />
      <BandwidthSection />
      <CpuSection />
      <RamSection />
      <TopViewersSection />
      <PlaybackSection />
      <MostWatchedSection />
    </>
  );
}

function DashboardHeader() {
  const t = useT();
  const { serverInfo } = useAdmin();
  const server = serverInfo?.name ?? 'KROMA';
  if (useBreakpoint() === 'base') {
    return (
      <ConsoleHeader overline={server} title={t('admin.dashboard')} aside={<RealtimeBadge />} />
    );
  }
  return (
    <ConsoleHeader title={server} suffix={t('admin.dashboardSuffix')} aside={<RealtimeBadge />} />
  );
}

function avatarsOf(roster: readonly AdminUser[]): Map<string, string | null> {
  return new Map(roster.map((member) => [member.id, member.avatarUrl ?? null]));
}

function useStopStream(reload: () => Promise<unknown>) {
  return async (session: PlaybackSession) => {
    if (await StopStreamModal.call({ session })) {
      await reload();
    }
  };
}

function NowPlayingSection() {
  const t = useT();
  const { client } = useAdminHost();
  const { reload, ...poll } = usePoll(
    ['admin', 'sessions'],
    () => client.admin.sessions(),
    SESSIONS_POLL_MS,
  );
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.nowPlaying')}</Section.Title>
      </Section.Header>
      <Polled poll={firstRead(poll)} rows={2}>
        {({ sessions }) => <NowPlaying sessions={sessions} reload={reload} />}
      </Polled>
    </Section.Root>
  );
}

interface NowPlayingProps {
  sessions: readonly PlaybackSession[];
  reload: () => Promise<unknown>;
}

function NowPlaying({ sessions, reload }: Readonly<NowPlayingProps>) {
  const t = useT();
  const canStopStreams = useCap('users.manage');
  const roster = useAccountRoster();
  const avatars = useMemo(() => avatarsOf(roster), [roster]);
  const askStop = useStopStream(reload);
  if (sessions.length === 0) {
    return (
      <EmptyState.Root size="sm" icon="player-play">
        <EmptyState.Title>{t('admin.noPlayback')}</EmptyState.Title>
      </EmptyState.Root>
    );
  }
  return (
    <Box gap={14}>
      {sessions.map((session) => (
        <NowPlayingCard
          key={session.id}
          s={session}
          avatarUrl={avatars.get(session.userId ?? '')}
          onStop={canStopStreams ? () => void askStop(session) : null}
        />
      ))}
    </Box>
  );
}
