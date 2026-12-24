import type { JobInfo } from '@kromatv/client/jobs';
import { TABULAR, useAdminHost, useAsyncAction, useCap } from '@kromatv/module-sdk';
import { useLocale, useT } from '@kromatv/ui';
import {
  Badge,
  type BadgeTone,
  Box,
  Button,
  Chip,
  Icon,
  IconButton,
  Progress,
  Row,
  Surface,
  Switch,
  Text,
  useBreakpoint,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { cronInWords } from '#admin/features/jobs/jobs-cron';
import { JobDetailPanel } from '#admin/features/jobs/jobs-detail.component';
import { dur, rel } from '#admin/features/jobs/jobs-format';
import { ScheduleModal } from '#admin/features/jobs/jobs-schedule.component';

/** How far a running job is, as the server's events last told it. */
export interface JobProgressCount {
  done: number;
  total: number;
}

const STATUS_TONE: Readonly<Record<string, BadgeTone>> = {
  success: 'success',
  failed: 'danger',
  cancelled: 'neutral',
  running: 'warning',
};

function StatusPill({ job }: Readonly<{ job: JobInfo }>) {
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

function ScheduleChip({ job, onEdit }: Readonly<{ job: JobInfo; onEdit?: () => void }>) {
  const t = useT();
  const locale = useLocale();
  const schedule = job.schedule;
  return (
    <Chip variant="surface" icon="calendar-clock" onPress={onEdit} disabled={!onEdit}>
      <Text variant="meta" color="textMuted">
        {schedule ? (cronInWords(schedule, { locale, t }) ?? schedule) : t('jobs.manual')}
      </Text>
      {job.customized ? <Text color="accent">•</Text> : null}
    </Chip>
  );
}

function NextRun({ job }: Readonly<{ job: JobInfo }>) {
  const t = useT();
  const locale = useLocale();
  if (!job.schedule || !job.enabled || !job.nextRunAt) {
    return null;
  }
  return (
    <Row gap={6}>
      <Icon name="clock" size={13} thickness={1.8} color="textMuted" />
      <Text variant="meta" color="textMuted">
        {t('jobs.next')} {rel(job.nextRunAt, locale)}
      </Text>
    </Row>
  );
}

function LastRun({ job }: Readonly<{ job: JobInfo }>) {
  const t = useT();
  const locale = useLocale();
  const last = job.lastRun;
  if (!last || job.running) {
    return null;
  }
  return (
    <Text variant="meta" color="textMuted">
      {t('jobs.last')} {rel(last.startedAt, locale)}
      {last.durationMs == null ? '' : ` · ${dur(last.durationMs)}`}
    </Text>
  );
}

function useJobName(job: JobInfo) {
  const t = useT();
  const key: string = job.key;
  return { name: t(`jobs.${key}.name`), description: t(`jobs.${key}.desc`) };
}

function JobTitle({ job }: Readonly<{ job: JobInfo }>) {
  const { name } = useJobName(job);
  return (
    <Row gap={10} shrink={1} minW={0}>
      <Text variant="label" shrink={1} accessibilityRole="header">
        {name}
      </Text>
      <StatusPill job={job} />
    </Row>
  );
}

function JobMeta({ job, onEdit }: Readonly<{ job: JobInfo; onEdit?: () => void }>) {
  const { description } = useJobName(job);
  return (
    <>
      <Text variant="meta" color="textDim">
        {description}
      </Text>
      <Row wrap gap={8} mt={8}>
        <ScheduleChip job={job} onEdit={onEdit} />
        <NextRun job={job} />
        <LastRun job={job} />
      </Row>
    </>
  );
}

interface ActionsProps {
  job: JobInfo;
  held: boolean;
  open: boolean;
  onRun: () => void;
  onCancel: () => void;
  onToggle?: () => void;
  onToggleOpen: () => void;
  onEdit?: () => void;
}

function RunOrCancel({ job, held, onRun, onCancel }: Readonly<ActionsProps>) {
  const t = useT();
  return job.running ? (
    <Button
      variant="danger"
      size="sm"
      icon="player-stop"
      label={t('jobs.cancel')}
      onPress={onCancel}
      disabled={held}
    />
  ) : (
    <Button
      variant="glass"
      size="sm"
      icon="player-play"
      label={t('jobs.runNow')}
      onPress={onRun}
      disabled={held}
    />
  );
}

function JobSwitch({ job, onToggle }: Readonly<Pick<ActionsProps, 'job' | 'onToggle'>>) {
  const { name } = useJobName(job);
  return job.schedule ? (
    <Switch checked={job.enabled} onCheckedChange={onToggle} label={name} />
  ) : null;
}

function HistoryToggle({
  open,
  onToggleOpen,
}: Readonly<Pick<ActionsProps, 'open' | 'onToggleOpen'>>) {
  const t = useT();
  return (
    <IconButton
      variant="ghost"
      icon={open ? 'chevron-up' : 'chevron-down'}
      label={t('jobs.history')}
      onPress={onToggleOpen}
    />
  );
}

function WideHead(actions: Readonly<ActionsProps>) {
  return (
    <Row between gap={16} px={22} py={18}>
      <Box grow={1} shrink={1} minW={0} gap={3}>
        <JobTitle job={actions.job} />
        <JobMeta job={actions.job} onEdit={actions.onEdit} />
      </Box>
      <Row shrink={0} gap={12}>
        <JobSwitch {...actions} />
        <RunOrCancel {...actions} />
        <HistoryToggle {...actions} />
      </Row>
    </Row>
  );
}

function PhoneHead(actions: Readonly<ActionsProps>) {
  return (
    <Box px={18} pt={16} pb={12} gap={4}>
      <Row between gap={12}>
        <JobTitle job={actions.job} />
        <JobSwitch {...actions} />
      </Row>
      <JobMeta job={actions.job} onEdit={actions.onEdit} />
      <Row between gap={12} mt={8}>
        <RunOrCancel {...actions} />
        <HistoryToggle {...actions} />
      </Row>
    </Box>
  );
}

function JobProgress({ count }: Readonly<{ count: JobProgressCount }>) {
  const t = useT();
  return (
    <Box px={22} pb={16}>
      {count.total > 0 ? (
        <Row gap={12}>
          <Box flex>
            <Progress value={count.done / count.total} rounded />
          </Box>
          <Text variant="meta" color="textMuted" shrink={0} style={TABULAR}>
            {count.done}/{count.total}
          </Text>
        </Row>
      ) : (
        <Row gap={8}>
          <Icon name="bolt" size={14} thickness={2} color="accent" />
          <Text variant="meta" color="accentText">
            {t('jobs.runningNow')}
          </Text>
        </Row>
      )}
    </Box>
  );
}

function progressOf(job: JobInfo, live: JobProgressCount | undefined): JobProgressCount | null {
  if (!job.running) {
    return null;
  }
  return live ?? { done: job.progressDone ?? 0, total: job.progressTotal ?? 0 };
}

function JobState({
  count,
  error,
}: Readonly<{ count: JobProgressCount | null; error: string | null }>) {
  return (
    <>
      {count ? <JobProgress count={count} /> : null}
      {error ? (
        <Text variant="meta" color="danger" px={22} pb={12}>
          {error}
        </Text>
      ) : null}
    </>
  );
}

function useJobActions(job: JobInfo, reload: () => void) {
  const { client } = useAdminHost();
  const action = useAsyncAction();
  const after = (sent: Promise<unknown>) => sent.then(reload);
  const editSchedule = async () => {
    if (await ScheduleModal.call({ job })) {
      reload();
    }
  };
  return {
    busy: action.busy,
    error: action.error,
    run: () => action.run(() => after(client.jobs.run(job.key))),
    cancel: () => action.run(() => after(client.jobs.cancel(job.key))),
    toggle: () => action.run(() => after(client.jobs.update(job.key, { enabled: !job.enabled }))),
    editSchedule: () => void editSchedule(),
  };
}

/** One background job: its schedule, last and next run, live progress, and the
 *  controls an account that manages settings has over it. */
export function JobCard({
  job,
  live,
  reload,
}: Readonly<{ job: JobInfo; live?: JobProgressCount; reload: () => void }>) {
  const canManage = useCap('settings.manage');
  const actions = useJobActions(job, reload);
  const [open, setOpen] = useState(false);
  const count = progressOf(job, live);
  const Head = useBreakpoint() === 'base' ? PhoneHead : WideHead;
  return (
    <Surface elevated pad="none" radius="xl" border="border" overflow="hidden">
      <Head
        job={job}
        held={!canManage || actions.busy}
        open={open}
        onRun={actions.run}
        onCancel={actions.cancel}
        onToggle={canManage ? actions.toggle : undefined}
        onToggleOpen={() => setOpen((was) => !was)}
        onEdit={canManage ? actions.editSchedule : undefined}
      />
      <JobState count={count} error={actions.error} />
      {open ? <JobDetailPanel jobKey={job.key} /> : null}
    </Surface>
  );
}
