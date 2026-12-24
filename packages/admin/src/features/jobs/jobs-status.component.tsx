import type { JobInfo } from '@kromatv/client/jobs';
import { useT } from '@kromatv/ui';
import { Badge, type BadgeTone } from '@kromatv/ui/kit';

const STATUS_TONE: Readonly<Record<string, BadgeTone>> = {
  success: 'success',
  failed: 'danger',
  cancelled: 'neutral',
};

/** Whether a job runs now, else how its last run ended. */
export function JobStatus({ job }: Readonly<{ job: JobInfo }>) {
  const t = useT();
  if (job.running) {
    return <Badge tone="warning">{t('jobs.status.running')}</Badge>;
  }
  const status = job.lastRun?.status;
  if (!status) {
    return null;
  }
  return <Badge tone={STATUS_TONE[status] ?? 'neutral'}>{t(`jobs.status.${status}`)}</Badge>;
}
