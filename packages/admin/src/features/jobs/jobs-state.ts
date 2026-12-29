import type { JobInfo, JobKey } from '@kromatv/client/jobs';
import { useFormat, useLocale, useT } from '@kromatv/ui';
import { cronInWords } from '#admin/features/jobs/jobs-cron';
import { rel } from '#admin/features/jobs/jobs-format';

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
  return live ?? { done: job.progressDone ?? 0, total: job.progressTotal ?? 0 };
}

/** What a job is called and what it does, in the reader's language. */
export function useJobWords(jobKey: JobKey) {
  const t = useT();
  const key: string = jobKey;
  return { name: t(`jobs.${key}.name`), description: t(`jobs.${key}.desc`) };
}

/** Says how far a moment is from now, in the reader's words. */
export function useRelative(): (ms: number) => string {
  const locale = useLocale();
  const { time } = useFormat();
  return (ms) => rel(ms, { locale, time });
}

/** Says a cron expression in the reader's words, `null` where there are none for it. */
export function useCronWords(): (expr: string) => string | null {
  const t = useT();
  const locale = useLocale();
  const { time } = useFormat();
  return (expr) => cronInWords(expr, { locale, t, time });
}

/** When a job runs, in words where its expression can be said in some. */
export function useScheduleWords({ schedule }: Pick<JobInfo, 'schedule'>): string {
  const t = useT();
  const wordsOf = useCronWords();
  return schedule ? (wordsOf(schedule) ?? schedule) : t('jobs.manual');
}
