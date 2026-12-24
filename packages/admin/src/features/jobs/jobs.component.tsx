import { KromaEvents } from '@kromatv/client/events';
import type { Category, JobInfo, JobKey } from '@kromatv/client/jobs';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, EmptyState, ListRow, Section, useBreakpoint } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { CapGate } from '#admin/shared/page/cap-gate.component';
import { ConsoleHeader } from '#admin/shared/console/console-header.component';
import { JobCard } from '#admin/features/jobs/jobs-card.component';
import { JobRow } from '#admin/features/jobs/jobs-row.component';
import { JobSheet } from '#admin/features/jobs/jobs-sheet.component';
import type { JobProgressCount } from '#admin/features/jobs/jobs-state';
import { RealtimeBadge } from '#admin/shared/page/realtime-badge.component';
import { Polled } from '#admin/shared/page/poll-status.component';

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

interface GroupsProps {
  jobs: readonly JobInfo[];
  live: LiveProgress;
  reload: () => void;
}

function JobCards({ jobs, live, reload }: Readonly<GroupsProps>) {
  return (
    <Box gap={14}>
      {jobs.map((job) => (
        <JobCard key={job.key} job={job} live={live[job.key]} reload={reload} />
      ))}
    </Box>
  );
}

function JobRows({ jobs, live, reload }: Readonly<GroupsProps>) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<JobKey | null>(null);
  const picked = jobs.find(({ key }) => key === shown);
  const show = (key: JobKey) => {
    setShown(key);
    setOpen(true);
  };
  return (
    <>
      <ListRow.Group>
        {jobs.map((job) => (
          <JobRow key={job.key} job={job} live={live[job.key]} onPress={() => show(job.key)} />
        ))}
      </ListRow.Group>
      {picked ? (
        <JobSheet
          job={picked}
          live={live[picked.key]}
          reload={reload}
          open={open}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function JobGroup({ category, ...group }: Readonly<GroupsProps & { category: Category }>) {
  const t = useT();
  const Jobs = useBreakpoint() === 'base' ? JobRows : JobCards;
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t(`jobs.cat.${category}`)}</Section.Title>
      </Section.Header>
      <Jobs {...group} />
    </Section.Root>
  );
}

function JobList() {
  const { client } = useAdminHost();
  const poll = usePoll(['admin', 'jobs'], () => client.jobs.list(), POLL_MS);
  return (
    <Polled poll={poll} rows={6}>
      {(data) => <JobGroups all={data.jobs} reload={poll.reload} />}
    </Polled>
  );
}

function JobGroups({
  all,
  reload,
}: Readonly<{ all: readonly JobInfo[]; reload: () => Promise<void> }>) {
  const t = useT();
  const live = useJobsLive(reload);
  const jobs = all.filter((job) => job.category !== 'pipeline');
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
      <ConsoleHeader
        title={t('admin.jobsTitle')}
        subtitle={t('admin.jobsSub')}
        aside={<RealtimeBadge />}
      />
      <CapGate cap="settings.manage">
        <JobList />
      </CapGate>
    </>
  );
}
