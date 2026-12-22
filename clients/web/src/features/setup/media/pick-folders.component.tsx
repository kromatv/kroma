import { FolderListEditor, StepFailure } from '@kromatv/admin';
import { useT } from '@kromatv/ui';
import { Button, GuidedFlow, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useAddFolders } from '#web/features/setup/media/use-libraries.hook';
import { StepFooter } from '#web/features/setup/step-footer.component';
import { StepHeader } from '#web/features/setup/step-header.component';

interface PickFoldersProps {
  onBack: () => void;
  onSkip?: () => void;
  onAdded: () => void;
}

function SkipStep({ onSkip }: Readonly<Pick<PickFoldersProps, 'onSkip'>>) {
  const t = useT();
  return onSkip ? (
    <Button variant="ghost" size="md" label={t('setup.skip')} onPress={onSkip} />
  ) : null;
}

/** Asks for the folders to scan. Without `onSkip`, the step cannot be skipped
 * from here. */
export function PickFolders({ onBack, onSkip, onAdded }: Readonly<PickFoldersProps>) {
  const t = useT();
  const [folders, setFolders] = useState<string[]>([]);
  const { busy, error, add } = useAddFolders(onAdded);
  return (
    <>
      <StepHeader title={t('setup.mediaTitle')} subtitle={t('setup.mediaSub')} />
      <GuidedFlow.Panel>
        <FolderListEditor folders={folders} onChange={setFolders} />
        <Text variant="meta" color="textDim">
          {t('setup.mediaHint')}
        </Text>
        <StepFailure error={error} />
      </GuidedFlow.Panel>
      <StepFooter onBack={onBack}>
        <SkipStep onSkip={onSkip} />
        <GuidedFlow.Next
          label={t('setup.mediaStart')}
          loading={busy}
          disabled={folders.length === 0}
          onPress={() => void add(folders)}
        />
      </StepFooter>
    </>
  );
}
