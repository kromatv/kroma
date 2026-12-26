import type { JobInfo, JobKey } from '@kromatv/client/jobs';
import { useLocale, useT } from '@kromatv/ui';
import { cronInWords } from '#admin/features/jobs/jobs-cron';

/** How far a running job is, as the server's events last told it. */
export interface JobProgressCount {
  done: number;
  total: number;
}

/** A job's progress while it runs, null once it stopped. */
export function progressOf(
  job: JobInfo,
  live: JobProgressCount | undefined,
): JobProgressCount | null {
  if (!job.running) {
    return null;
  }
  return live ?? { done: Number(job.progressDone), total: Number(job.progressTotal) };
}

/** What a job is called and what it does, in the reader's language. */
export function useJobWords(jobKey: JobKey) {
  const t = useT();
  const key: string = jobKey;
  return { name: t(`jobs.${key}.name`), description: t(`jobs.${key}.desc`) };
}

/** When a job runs, in words where its expression can be said in some. */
export function useScheduleWords({ schedule }: Pick<JobInfo, 'schedule'>): string {
  const t = useT();
  const locale = useLocale();
  return schedule ? (cronInWords(schedule, { locale, t }) ?? schedule) : t('jobs.manual');
}
