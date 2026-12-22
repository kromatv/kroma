import { useCap, useT } from '@kromatv/module-sdk';
import { Button, IconButton, PageHeader } from '@kromatv/ui/kit';
import { useState } from 'react';
import { LimitsModal } from './limits-modal.component';
import { ManualGrabModal } from './manual-grab.component';

interface ToolProps {
  onChanged: () => Promise<void>;
}

/** The page title with its two tools: a manual add, and the engine's limits for
 *  whoever may change settings. `onChanged` runs after either went through. */
export function DownloadsHeader({ onChanged }: Readonly<ToolProps>) {
  const t = useT();
  const canSettings = useCap('settings.manage');
  return (
    <PageHeader.Root mb={24}>
      <PageHeader.Title>{t('admin.downloadsTitle')}</PageHeader.Title>
      <PageHeader.Subtitle>{t('admin.downloadsSub')}</PageHeader.Subtitle>
      <PageHeader.Actions>
        {canSettings ? <LimitsTool onChanged={onChanged} /> : null}
        <ManualAddTool onChanged={onChanged} />
      </PageHeader.Actions>
    </PageHeader.Root>
  );
}

function LimitsTool({ onChanged }: Readonly<ToolProps>) {
  const t = useT();
  const editLimits = async () => {
    if (await LimitsModal.call()) {
      await onChanged();
    }
  };
  return (
    <>
      <IconButton
        icon="settings"
        label={t('downloads.settings')}
        onPress={() => void editLimits()}
      />
      <LimitsModal />
    </>
  );
}

function ManualAddTool({ onChanged }: Readonly<ToolProps>) {
  const t = useT();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <Button
        variant="primary"
        icon="plus"
        label={t('manual.title')}
        onPress={() => setAdding(true)}
      />
      {adding ? (
        <ManualGrabModal onClose={() => setAdding(false)} onAdded={() => void onChanged()} />
      ) : null}
    </>
  );
}
