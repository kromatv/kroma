import { useT } from '@kromatv/ui';
import { GuidedFlow } from '@kromatv/ui/kit';
import { StepFailure } from '@kromatv/admin';
import { useCounted } from '#web/features/setup/use-counted.hook';
import { StepFooter } from '#web/features/setup/step-footer.component';
import { StepHeader } from '#web/features/setup/step-header.component';
import { StepSwitch } from '#web/features/setup/step-switch.component';

/** Whether this server is counted among the KROMA servers running in the
 * world. One sentence and one switch, in the state the server holds. */
export function PrivacyStep({
  onBack,
  onContinue,
}: Readonly<{ onBack: () => void; onContinue: () => void }>) {
  const t = useT();
  const { counted, setCounted, busy, confirm, failed } = useCounted(onContinue);
  return (
    <>
      <StepHeader title={t('setup.privacyTitle')} subtitle={t('setup.privacySub')} />
      <GuidedFlow.Panel>
        <StepFailure error={failed ? t('setup.privacyReadFailed') : null} />
        {counted === null ? null : (
          <StepSwitch
            icon="shield-check"
            label={t('setup.privacySwitch')}
            checked={counted}
            onCheckedChange={setCounted}
          />
        )}
      </GuidedFlow.Panel>
      <StepFooter onBack={onBack}>
        <GuidedFlow.Next
          label={t('setup.privacyConfirm')}
          loading={busy}
          onPress={() => void confirm()}
        />
      </StepFooter>
    </>
  );
}
