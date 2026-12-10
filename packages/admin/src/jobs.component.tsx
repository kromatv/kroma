import { KromaEvents } from '@kromatv/client/events';
import type { Category, JobInfo } from '@kromatv/client/jobs';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, EmptyState, PageHeader, Section, TableSkeleton } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { CapGate } from '#admin/cap-gate.component';
import { JobCard, type JobProgressCount } from '#admin/jobs-card.component';
import { RealtimeBadge } from '#admin/realtime-badge.component';

const POLL_MS = 6000;

type LiveProgress = Readonly<Record<string, JobProgressCount>>;

function useJobsLive(reload: () => Promise<void>): LiveProgress {
  const { client, apiBase } = useAdminHost();
  const [live, setLive] = useState<LiveProgress>({});
  useEffect(() => {
    const ev = new KromaEvents(apiBase, {
      token: () => client.sessionToken,
      refresh: () => client.refreshSession(),
      onEvent: (e) => {
        if (e.type === 'job.progress') {
          setLive((was) => ({ ...was, [e.key]: { done: e.done, total: e.total } }));
        } else if (e.type === 'job.started' || e.type === 'job.finished') {
          void reload();
        }
      },
    });
    ev.connect();
    return () => ev.close();
  }, [reload, client, apiBase]);
  return live;
}

interface GroupProps {
  category: Category;
  jobs: readonly JobInfo[];
  live: LiveProgress;
  reload: () => void;
}

function JobGroup({ category, jobs, live, reload }: Readonly<GroupProps>) {
  const t = useT();
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t(`jobs.cat.${category}`)}</Section.Title>
      </Section.Header>
      <Box gap={14}>
        {jobs.map((job) => (
          <JobCard key={job.key} job={job} live={live[job.key]} reload={reload} />
        ))}
      </Box>
    </Section.Root>
  );
}

function JobList() {
  const t = useT();
  const { client } = useAdminHost();
  const { data, reload } = usePoll(['admin', 'jobs'], () => client.jobs.list(), POLL_MS);
  const live = useJobsLive(reload);
  if (data === null) {
    return <TableSkeleton rows={6} />;
  }
  const jobs = data.jobs.filter((job) => job.category !== 'pipeline');
  if (jobs.length === 0) {
    return (
      <EmptyState.Root icon="clock-bolt">
        <EmptyState.Title>{t('jobs.empty')}</EmptyState.Title>
      </EmptyState.Root>
    );
  }
  const categories = [...new Set(jobs.map((job) => job.category))];
  return categories.map((category) => (
    <JobGroup
      key={category}
      category={category}
      jobs={jobs.filter((job) => job.category === category)}
      live={live}
      reload={() => void reload()}
    />
  ));
}

/** Every background job but the pipeline's stages, by category, with live
 *  progress, its last runs and logs, and the controls of an account that
 *  manages settings. */
export function JobsScreen() {
  const t = useT();
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.jobsTitle')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.jobsSub')}</PageHeader.Subtitle>
        <PageHeader.Actions>
          <RealtimeBadge />
        </PageHeader.Actions>
      </PageHeader.Root>
      <CapGate cap="settings.manage">
        <JobList />
      </CapGate>
    </>
  );
}
