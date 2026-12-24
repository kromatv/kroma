import type { JobInfo } from '@kromatv/client/jobs';
import { useLocale, useT } from '@kromatv/ui';
import { ListRow } from '@kromatv/ui/kit';
import { rel } from '#admin/features/jobs/jobs-format';
import { JobProgress } from '#admin/features/jobs/jobs-progress.component';
import {
  type JobProgressCount,
  progressOf,
  useJobWords,
  useScheduleWords,
} from '#admin/features/jobs/jobs-state';
import { JobStatus } from '#admin/features/jobs/jobs-status.component';

function usePlan(job: JobInfo): string {
  const t = useT();
  const locale = useLocale();
  const words = useScheduleWords(job);
  if (!job.schedule) {
    return words;
  }
  if (!job.enabled) {
    return `${words} · ${t('jobs.paused')}`;
  }
  return job.nextRunAt ? `${words} · ${rel(job.nextRunAt, locale)}` : words;
}

interface JobRowProps {
  job: JobInfo;
  live?: JobProgressCount;
  onPress: () => void;
}

/** One background job on a phone: its name, when it runs, and its state only
 *  while it runs or once it failed. A press opens the rest. */
export function JobRow({ job, live, onPress }: Readonly<JobRowProps>) {
  const { name } = useJobWords(job.key);
  const plan = usePlan(job);
  const count = progressOf(job, live);
  const told = job.running || job.lastRun?.status === 'failed';
  return (
    <ListRow.Root chevron onPress={onPress}>
      <ListRow.Label>{name}</ListRow.Label>
      {count ? <JobProgress count={count} /> : <ListRow.Hint>{plan}</ListRow.Hint>}
      {told ? (
        <ListRow.Trailing>
          <JobStatus job={job} />
        </ListRow.Trailing>
      ) : null}
    </ListRow.Root>
  );
}
