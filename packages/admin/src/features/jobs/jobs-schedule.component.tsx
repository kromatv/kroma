import { KromaApiError } from '@kromatv/client';
import type { JobInfo } from '@kromatv/client/jobs';
import { useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useLocale, useT } from '@kromatv/ui';
import {
  Badge,
  Box,
  Button,
  Chip,
  Dialog,
  Field,
  fontSizes,
  Row,
  resolveStyles,
  styles,
  Text,
  useStyleScope,
  useStyles,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { createCallable } from 'react-call';
import { cronInWords } from '#admin/features/jobs/jobs-cron';

const sDefinition = styles({
  mono: { font: 'mono' },
  resetLabel: { fontSize: fontSizes.caption, fontWeight: '600' },
});

const PRESETS = ['0 * * * *', '0 4 * * *', '0 5 * * *', '0 3 * * 0', '0 3 1 * *'] as const;

function useScheduleWords(): (expr: string) => string | null {
  const t = useT();
  const locale = useLocale();
  return (expr) => cronInWords(expr, { locale, t });
}

function Presets({ onPick }: Readonly<{ onPick: (expr: string) => void }>) {
  const t = useT();
  const wordsOf = useScheduleWords();
  return (
    <Row wrap gap={8}>
      {PRESETS.map((expr) => (
        <Chip
          key={expr}
          variant="surface"
          label={wordsOf(expr) ?? expr}
          onPress={() => onPick(expr)}
        />
      ))}
      <Chip variant="surface" label={t('jobs.manual')} onPress={() => onPick('')} />
    </Row>
  );
}

function ResetDefault({ schedule, onReset }: Readonly<{ schedule: string; onReset: () => void }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const wordsOf = useScheduleWords();
  return (
    <Box self="flex-start">
      <Button variant="ghost" size="sm" label={t('jobs.resetDefault')} onPress={onReset}>
        <Text color="accentText" style={s.resetLabel}>
          {t('jobs.resetDefault')}
        </Text>
        <Badge tone="neutral">{wordsOf(schedule) ?? schedule}</Badge>
      </Button>
    </Box>
  );
}

function useScheduleSave(job: JobInfo, onSaved: () => void) {
  const t = useT();
  const { client } = useAdminHost();
  const { busy, error, run } = useAsyncAction();
  const save = (value: string) =>
    run(
      async () => {
        await client.jobs.update(job.key, { schedule: value.trim() || null });
        onSaved();
      },
      (e) =>
        e instanceof KromaApiError && e.status === 400
          ? t('jobs.cronInvalid')
          : t('jobs.saveFailed'),
    );
  return { busy, error, save };
}

function CronField({
  value,
  onChange,
}: Readonly<{ value: string; onChange: (v: string) => void }>) {
  const t = useT();
  const scope = useStyleScope();
  const reading = useScheduleWords()(value);
  useThemeVersion();
  return (
    <Field.Root label={t('jobs.cronExpr')}>
      <Field.Input
        icon="clock"
        value={value}
        onValueChange={onChange}
        placeholder="0 4 * * *"
        textStyle={resolveStyles(sDefinition, scope).mono}
      />
      {reading ? <Field.Hint>{reading}</Field.Hint> : null}
    </Field.Root>
  );
}

/** Edits when a background job runs: a cron expression, a preset, manual only,
 *  or its default again. Ends `true` once the server took the new schedule. */
export const ScheduleModal = createCallable<{ job: JobInfo }, boolean>(({ call, job }) => {
  const t = useT();
  const [value, setValue] = useState(job.schedule ?? '');
  const { busy, error, save } = useScheduleSave(job, () => call.end(true));
  const fallback = job.defaultSchedule;
  return (
    <Dialog.Root open title={t('jobs.editSchedule')} width="md" onClose={() => call.end(false)}>
      <CronField value={value} onChange={setValue} />
      <Presets onPick={setValue} />
      <Text variant="meta" color="textDim">
        {t('jobs.cronHint')}
      </Text>
      {fallback && fallback !== value ? (
        <ResetDefault schedule={fallback} onReset={() => setValue(fallback)} />
      ) : null}
      {error ? (
        <Text variant="meta" color="danger">
          {error}
        </Text>
      ) : null}
      <Dialog.Actions
        onCancel={() => call.end(false)}
        cancelLabel={t('common.cancel')}
        onConfirm={() => void save(value)}
        confirmLabel={busy ? t('jobs.saving') : t('common.save')}
        busy={busy}
      />
    </Dialog.Root>
  );
});
