import { apiErrorText } from '@kromatv/client';
import type { JobInfo } from '@kromatv/client/jobs';
import { useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { ScheduleModal } from '#admin/features/jobs/jobs-schedule.component';

export interface JobActions {
  held: boolean;
  error: string | null;
  run: () => void;
  cancel: () => void;
  toggle: () => void;
  editSchedule: () => void;
}

/** What an account that manages settings may do to a job. */
export function useJobsActions(job: JobInfo, reload: () => void): JobActions {
  const t = useT();
  const { client } = useAdminHost();
  const action = useAsyncAction();
  const refused = (cause: unknown) => apiErrorText(cause, t('error.internal'));
  const send = (request: () => Promise<unknown>) => () =>
    void action.run(() => request().then(reload), refused);
  const editSchedule = async () => {
    if (await ScheduleModal.call({ job })) {
      reload();
    }
  };
  const enabled = !job.enabled;
  return {
    held: action.busy,
    error: action.error,
    run: send(() => client.jobs.run(job.key)),
    cancel: send(() => client.jobs.cancel(job.key)),
    toggle: send(() => client.jobs.update(job.key, { enabled })),
    editSchedule: () => void editSchedule(),
  };
}
