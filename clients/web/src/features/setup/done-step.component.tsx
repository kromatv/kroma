import { useT } from '@kromatv/ui';
import { GuidedFlow } from '@kromatv/ui/kit';
import { StepHeader } from '#web/features/setup/step-header.component';

/** The last screen: nothing left to answer, and the way into the library. */
export function DoneStep({ onOpen }: Readonly<{ onOpen: () => void }>) {
  const t = useT();
  return (
    <>
      <StepHeader title={t('setup.doneTitle')} subtitle={t('setup.doneSub')} />
      <GuidedFlow.Panel>{null}</GuidedFlow.Panel>
      <GuidedFlow.Footer>
        <GuidedFlow.Actions>
          <GuidedFlow.Next label={t('setup.doneOpen')} onPress={onOpen} />
        </GuidedFlow.Actions>
      </GuidedFlow.Footer>
    </>
  );
}
