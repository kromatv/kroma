import type { JobInfo } from '@kromatv/client/jobs';
import type { Locale } from '@kromatv/i18n';
import { SettingLine, SettingLink } from '@kromatv/module-sdk';
import { useLocale, useT } from '@kromatv/ui';
import { ActionRow, Box, Callout, Drawer, ListRow, Section, Switch, Text } from '@kromatv/ui/kit';
import { type JobActions, useJobsActions } from '#admin/features/jobs/jobs-actions.hook';
import type { JobProps } from '#admin/features/jobs/jobs-line.component';
import { JobHistory } from '#admin/features/jobs/jobs-detail.component';
import { dur, rel } from '#admin/features/jobs/jobs-format';
import { JobProgress } from '#admin/features/jobs/jobs-progress.component';
import { JobRunButton } from '#admin/features/jobs/jobs-run-button.component';
import { progressOf, useJobWords, useScheduleWords } from '#admin/features/jobs/jobs-state';
import { JobStatus } from '#admin/features/jobs/jobs-status.component';

interface PlanProps {
  job: JobInfo;
  actions: JobActions;
}

function Fact({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <SettingLine label={label}>
      <Text color="textMuted">{value}</Text>
    </SettingLine>
  );
}

function ScheduleLine({ job, actions }: Readonly<PlanProps>) {
  const t = useT();
  const words = useScheduleWords(job);
  const label = t('jobs.schedule');
  return actions.editSchedule ? (
    <SettingLink label={label} value={words} unset={!job.schedule} onPress={actions.editSchedule} />
  ) : (
    <Fact label={label} value={words} />
  );
}

function AutomaticLine({ job, actions }: Readonly<PlanProps>) {
  const t = useT();
  const label = t('jobs.automatic');
  return (
    <SettingLine label={label}>
      <Switch
        checked={job.enabled}
        onCheckedChange={actions.toggle}
        disabled={!actions.toggle}
        label={label}
      />
    </SettingLine>
  );
}

function lastRunOf({ lastRun }: JobInfo, locale: Locale): string | null {
  if (!lastRun) {
    return null;
  }
  const took = lastRun.durationMs == null ? null : dur(lastRun.durationMs);
  return [rel(lastRun.startedAt, locale), took].filter(Boolean).join(' · ');
}

function JobPlan({ job, actions }: Readonly<PlanProps>) {
  const t = useT();
  const locale = useLocale();
  const next = job.schedule && job.enabled ? job.nextRunAt : null;
  const last = lastRunOf(job, locale);
  return (
    <ListRow.Group>
      <ScheduleLine job={job} actions={actions} />
      {job.schedule ? <AutomaticLine job={job} actions={actions} /> : null}
      {next ? <Fact label={t('jobs.nextRun')} value={rel(next, locale)} /> : null}
      {last ? <Fact label={t('jobs.lastRun')} value={last} /> : null}
    </ListRow.Group>
  );
}

function JobAbout({ job }: Readonly<{ job: JobInfo }>) {
  return (
    <Box gap={10} align="flex-start">
      <JobStatus job={job} />
      <Text color="textMuted">{useJobWords(job.key).description}</Text>
    </Box>
  );
}

type BodyProps = PlanProps & Pick<JobProps, 'live'>;

function JobBody({ job, live, actions }: Readonly<BodyProps>) {
  const t = useT();
  const count = progressOf(job, live);
  return (
    <Box gap={24}>
      <JobAbout job={job} />
      {actions.error ? (
        <Callout.Root tone="danger">
          <Callout.Title>{actions.error}</Callout.Title>
        </Callout.Root>
      ) : null}
      {count ? <JobProgress count={count} /> : null}
      <JobPlan job={job} actions={actions} />
      <Section.Root>
        <Section.Header>
          <Section.Title>{t('jobs.history')}</Section.Title>
        </Section.Header>
        <JobHistory jobKey={job.key} />
      </Section.Root>
    </Box>
  );
}

interface JobSheetProps extends JobProps {
  open: boolean;
  onClose: () => void;
}

/** One background job on a phone: what it does, when it runs, its last runs
 *  with their logs, and the button that starts or stops it. */
export function JobSheet({ job, live, reload, open, onClose }: Readonly<JobSheetProps>) {
  const actions = useJobsActions(job, reload);
  const { name } = useJobWords(job.key);
  return (
    <Drawer.Root open={open} onClose={onClose} side="bottom" title={name}>
      <Drawer.Panel>
        <JobBody job={job} live={live} actions={actions} />
      </Drawer.Panel>
      <Drawer.Footer>
        <ActionRow>
          <JobRunButton job={job} actions={actions} />
        </ActionRow>
      </Drawer.Footer>
    </Drawer.Root>
  );
}
