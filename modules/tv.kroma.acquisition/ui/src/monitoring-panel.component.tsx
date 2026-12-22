import { apiErrorText } from '@kromatv/client';
import { type SlotProps, useT } from '@kromatv/module-sdk';
import { Button, Callout, CardSkeleton, Section } from '@kromatv/ui/kit';
import { TitleFilesTable } from './title-files-table.component';
import { TitleGoal } from './title-goal.component';
import { useTitleQuality } from './use-title-quality.hook';

export function MonitoringPanel(asked: Readonly<SlotProps['monitoring.detail']>) {
  const t = useT();
  const { title, rules, goal, loading } = useTitleQuality(asked.kind, asked.tmdbId);
  const reload = () => void title.reload();
  return (
    <Section.Root gap={14}>
      <Section.Header>
        <Section.Title>{t('acq.titleQuality')}</Section.Title>
      </Section.Header>
      {title.failed ? <TitleRulesFailure error={title.error} onRetry={reload} /> : null}
      {title.data && goal ? (
        <TitleGoal
          asked={asked}
          goal={goal}
          view={title.data}
          rules={rules}
          onChanged={title.reload}
        />
      ) : null}
      {loading ? <CardSkeleton fields={3} /> : null}
      {title.data ? (
        <TitleFilesTable kind={asked.kind} files={title.data.files} goal={goal} />
      ) : null}
    </Section.Root>
  );
}

function TitleRulesFailure({ error, onRetry }: Readonly<{ error: unknown; onRetry: () => void }>) {
  const t = useT();
  return (
    <Callout.Root tone="danger">
      <Callout.Title>{t('acq.titleRulesFailed')}</Callout.Title>
      <Callout.Detail>{apiErrorText(error, '')}</Callout.Detail>
      <Callout.Actions>
        <Button
          variant="ghost"
          size="sm"
          icon="refresh"
          label={t('error.retry')}
          onPress={onRetry}
        />
      </Callout.Actions>
    </Callout.Root>
  );
}
