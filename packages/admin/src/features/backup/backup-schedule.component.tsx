import { apiErrorText } from '@kromatv/client';
import type { BackupSchedule, BackupScheduleChange } from '@kromatv/client/admin';
import { JobKey } from '@kromatv/client/jobs';
import { useFormat, useT } from '@kromatv/ui';
import { Box, Callout, ListRow, NumberField, Section, Switch } from '@kromatv/ui/kit';
import { SettingLine, useAdminHost } from '@kromatv/module-sdk';
import { useQuery } from '@tanstack/react-query';
import { AdminLink } from '#admin/shared/platform/admin-platform';
import { FolderField } from '#admin/shared/folders/folder-field.component';
import { type LastBackup, lastBackup } from '#admin/features/backup/last-backup';
import {
  type BackupRefusal,
  useBackupSchedule,
} from '#admin/features/backup/use-backup-schedule.hook';

const SAVE_JOB = JobKey.parse('backup.save');
const MAX_KEEP = 365;
const KEEP_WIDTH = 112;

interface RowsProps {
  schedule: BackupSchedule;
  onChange: (patch: BackupScheduleChange) => void;
}

function ScheduleWhenLink() {
  const t = useT();
  return (
    <AdminLink to="/admin/jobs">
      <ListRow.Root>
        <ListRow.Label>{t('admin.backupScheduleWhen')}</ListRow.Label>
      </ListRow.Root>
    </AdminLink>
  );
}

function ScheduleRows({ schedule, onChange }: Readonly<RowsProps>) {
  const t = useT();
  const enabled = t('admin.backupScheduleSwitch');
  const keep = t('admin.backupScheduleKeep');
  return (
    <ListRow.Group>
      <SettingLine label={enabled} hint={t('admin.backupScheduleHint')}>
        <Switch
          checked={schedule.enabled}
          onCheckedChange={(on) => onChange({ enabled: on })}
          label={enabled}
        />
      </SettingLine>
      <SettingLine label={keep}>
        <Box w={KEEP_WIDTH}>
          <NumberField
            label={keep}
            value={schedule.keep}
            min={1}
            max={MAX_KEEP}
            onValueChange={(count) => onChange({ keep: count })}
          />
        </Box>
      </SettingLine>
      <ScheduleWhenLink />
    </ListRow.Group>
  );
}

function ScheduleFolder({ schedule, onChange }: Readonly<RowsProps>) {
  const t = useT();
  return (
    <FolderField
      value={schedule.folder}
      placeholder={t('admin.backupScheduleFolder')}
      onChange={(folder) => onChange({ folder })}
      onClear={schedule.chosen ? () => onChange({ folder: '' }) : undefined}
    />
  );
}

function useLastBackup(): LastBackup {
  const { client } = useAdminHost();
  const { data } = useQuery({
    queryKey: ['admin', 'jobs', SAVE_JOB],
    queryFn: () => client.jobs.detail(SAVE_JOB),
  });
  return lastBackup(data);
}

function FailedBackup({ at, error }: Readonly<{ at: number; error: string | null }>) {
  const t = useT();
  const fmt = useFormat();
  return (
    <Callout.Root tone="danger" icon="alert-triangle">
      <Callout.Title>
        {t('admin.backupScheduleLastFailed', { when: fmt.elapsed(at) })}
      </Callout.Title>
      {error ? <Callout.Detail>{error}</Callout.Detail> : null}
    </Callout.Root>
  );
}

function useLastBackupNote(last: LastBackup): string | null {
  const t = useT();
  const fmt = useFormat();
  if (last.kind === 'failed') {
    return null;
  }
  return last.kind === 'saved'
    ? t('admin.backupScheduleLast', { when: fmt.elapsed(last.at) })
    : t('admin.backupScheduleNone');
}

function ScheduleRefusal({ refusal }: Readonly<{ refusal: BackupRefusal | null }>) {
  const t = useT();
  if (!refusal) {
    return null;
  }
  return (
    <Callout.Root tone="danger" icon="alert-triangle">
      <Callout.Title>{apiErrorText(refusal.cause, t('admin.backupScheduleFailed'))}</Callout.Title>
    </Callout.Root>
  );
}

/** The backups the server saves by itself: the switch, the folder they go to,
 * how many it keeps, and how the last one went. */
export function BackupScheduleSection() {
  const t = useT();
  const { client } = useAdminHost();
  const { schedule, refusal, change } = useBackupSchedule(client);
  const last = useLastBackup();
  const note = useLastBackupNote(last);
  if (!schedule) {
    return null;
  }
  const save = (patch: BackupScheduleChange) => void change(patch);
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.backupScheduleTitle')}</Section.Title>
      </Section.Header>
      <Box gap={12}>
        <ScheduleRows schedule={schedule} onChange={save} />
        <ScheduleFolder schedule={schedule} onChange={save} />
        <ScheduleRefusal refusal={refusal} />
        {last.kind === 'failed' ? <FailedBackup at={last.at} error={last.error} /> : null}
      </Box>
      {note ? <Section.Footer>{note}</Section.Footer> : null}
    </Section.Root>
  );
}
