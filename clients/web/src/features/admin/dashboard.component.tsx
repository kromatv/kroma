import { hasPermission } from '@kromatv/client/accounts';
import type { PlaybackSession } from '@kromatv/client/admin';
import { useT } from '@kromatv/ui';
import { Box, EmptyState, Section } from '@kromatv/ui/kit';
import { useMemo } from 'react';
import { useAccountRoster } from '#web/features/admin/dashboard-accounts.hook';
import { MissingCallout } from '#web/features/admin/dashboard-library.component';
import {
  BandwidthSection,
  CpuSection,
  RamSection,
} from '#web/features/admin/dashboard-metrics.component';
import { MostWatchedSection } from '#web/features/admin/dashboard-most-watched.component';
import {
  NowPlayingCard,
  StopStreamModal,
} from '#web/features/admin/dashboard-now-playing.component';
import { PlaybackSection } from '#web/features/admin/dashboard-playback.component';
import { TopViewersSection } from '#web/features/admin/dashboard-top-viewers.component';
import { TranscodingSection } from '#web/features/admin/dashboard-transcoding.component';
import { UpdateCallout } from '#web/features/admin/dashboard-update.component';
import { RealtimeBadge } from '#web/features/admin/realtime-badge.component';
import { SetupChecklist } from '#web/features/admin/setup-checklist.component';
import { PageHeader, useAdmin, usePoll } from '#web/features/admin/shell';
import { useAuth } from '#web/shared/lib/auth';

const SESSIONS_POLL_MS = 3000;
const TRANSCODES_POLL_MS = 3000;

export function DashboardScreen() {
  const t = useT();
  const { user, client } = useAuth();
  const { serverInfo } = useAdmin();
  const canManageLibrary = !!user && hasPermission(user, 'library.manage');
  const canManageSettings = !!user && hasPermission(user, 'settings.manage');
  const canStopStreams = !!user && hasPermission(user, 'users.manage');

  const { data: sessionsData, reload: reloadSessions } = usePoll(
    ['admin', 'sessions'],
    () => client.admin.sessions(),
    SESSIONS_POLL_MS,
  );
  const { data: transcodes } = usePoll(
    ['admin', 'transcodes'],
    () => client.admin.transcodes(),
    TRANSCODES_POLL_MS,
  );
  const roster = useAccountRoster();

  const sessions = sessionsData?.sessions ?? [];
  const askStop = async (session: PlaybackSession) => {
    if (await StopStreamModal.call({ session })) {
      await reloadSessions();
    }
  };
  const avatarByUser = useMemo(() => {
    const known = new Map<string, string | null>();
    for (const member of roster) {
      known.set(member.id, member.avatarUrl ?? null);
    }
    return known;
  }, [roster]);

  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title suffix={t('admin.dashboardSuffix')}>
          {serverInfo?.name ?? 'KROMA'}
        </PageHeader.Title>
        <PageHeader.Actions>
          <RealtimeBadge />
        </PageHeader.Actions>
      </PageHeader.Root>

      <SetupChecklist />
      {canManageSettings ? <UpdateCallout /> : null}
      {canManageLibrary ? (
        <Box mt={24}>
          <MissingCallout />
        </Box>
      ) : null}

      <Section.Root mt={28}>
        <Section.Header>
          <Section.Title>{t('admin.nowPlaying')}</Section.Title>
        </Section.Header>
        {sessions.length === 0 ? (
          <EmptyState.Root icon="player-play">
            <EmptyState.Title>{t('admin.noPlayback')}</EmptyState.Title>
          </EmptyState.Root>
        ) : (
          <Box gap={14}>
            {sessions.map((session) => (
              <NowPlayingCard
                key={session.id}
                s={session}
                avatarUrl={session.userId ? avatarByUser.get(session.userId) : null}
                onStop={canStopStreams ? () => void askStop(session) : null}
              />
            ))}
          </Box>
        )}
      </Section.Root>

      <TranscodingSection data={transcodes} />

      <BandwidthSection />
      <CpuSection />
      <RamSection />

      <TopViewersSection />
      <PlaybackSection />
      <MostWatchedSection />
    </>
  );
}
