import type { JobInfo } from '@kromatv/client/jobs';
import { useT } from '@kromatv/ui';
import { Button, type ButtonProps } from '@kromatv/ui/kit';
import type { JobActions } from '#admin/features/jobs/jobs-actions.hook';

interface JobRunButtonProps extends Pick<ButtonProps, 'size'> {
  job: JobInfo;
  actions: JobActions;
}

/** Starts a job now, or stops the one running. */
export function JobRunButton({ job, actions, size }: Readonly<JobRunButtonProps>) {
  const t = useT();
  return job.running ? (
    <Button
      variant="danger"
      size={size}
      icon="player-stop"
      label={t('jobs.cancel')}
      onPress={actions.cancel}
      disabled={actions.held}
    />
  ) : (
    <Button
      variant="glass"
      size={size}
      icon="player-play"
      label={t('jobs.runNow')}
      onPress={actions.run}
      disabled={actions.held}
    />
  );
}
