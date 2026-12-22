import { type BackupRefusal, StepFailure } from '@kromatv/admin';
import { apiErrorText } from '@kromatv/client';
import { useT } from '@kromatv/ui';
import { GuidedFlow } from '@kromatv/ui/kit';
import { useBackupsAnswer } from '#web/features/setup/use-backups-answer.hook';
import { StepFooter } from '#web/features/setup/step-footer.component';
import { StepHeader } from '#web/features/setup/step-header.component';
import { StepSwitch } from '#web/features/setup/step-switch.component';

function useFailure({
  failed,
  refusal,
}: Readonly<{ failed: boolean; refusal: BackupRefusal | null }>): string | null {
  const t = useT();
  if (refusal) {
    return apiErrorText(refusal.cause, t('setup.backupsFailed'));
  }
  return failed ? t('setup.backupsReadFailed') : null;
}

/** Whether the server backs itself up each night. One sentence and one
 * switch, in the state the server holds: off on a new server. */
export function BackupsStep({
  onBack,
  onContinue,
}: Readonly<{ onBack: () => void; onContinue: () => void }>) {
  const t = useT();
  const { enabled, setEnabled, busy, confirm, failed, refusal } = useBackupsAnswer(onContinue);
  const error = useFailure({ failed, refusal });
  return (
    <>
      <StepHeader title={t('setup.backupsTitle')} subtitle={t('setup.backupsSub')} />
      <GuidedFlow.Panel>
        <StepFailure error={error} />
        {enabled === null ? null : (
          <StepSwitch
            icon="archive"
            label={t('setup.backupsSwitch')}
            checked={enabled}
            onCheckedChange={setEnabled}
          />
        )}
      </GuidedFlow.Panel>
      <StepFooter onBack={onBack}>
        <GuidedFlow.Next loading={busy} onPress={() => void confirm()} />
      </StepFooter>
    </>
  );
}
