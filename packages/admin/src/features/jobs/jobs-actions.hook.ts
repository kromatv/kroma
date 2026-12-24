import { apiErrorText } from '@kromatv/client';
import type { JobInfo } from '@kromatv/client/jobs';
import { useAdminHost, useAsyncAction, useCap } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { ScheduleModal } from '#admin/features/jobs/jobs-schedule.component';

export interface JobActions {
  held: boolean;
  error: string | null;
  run: () => void;
  cancel: () => void;
  toggle?: () => void;
  editSchedule?: () => void;
}

/** What this account may do to a job. A schedule only an account that manages
 *  settings may change is left without its action. */
export function useJobsActions(job: JobInfo, reload: () => void): JobActions {
  const t = useT();
  const { client } = useAdminHost();
  const canManage = useCap('settings.manage');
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
    held: !canManage || action.busy,
    error: action.error,
    run: send(() => client.jobs.run(job.key)),
    cancel: send(() => client.jobs.cancel(job.key)),
    toggle: canManage ? send(() => client.jobs.update(job.key, { enabled })) : undefined,
    editSchedule: canManage ? () => void editSchedule() : undefined,
  };
}
