import { useT } from '@kromatv/module-sdk';
import { ChoiceList, Dialog, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import type { DownloadView } from './schemas';

const DATA = 'data';

interface RemoveDownloadDialogProps {
  dl: DownloadView;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (options: { deleteData: boolean }) => void;
}

export function RemoveDownloadDialog({
  dl,
  busy,
  onCancel,
  onConfirm,
}: Readonly<RemoveDownloadDialogProps>) {
  const t = useT();
  const [wiped, setWiped] = useState([DATA]);
  return (
    <Dialog.Root open title={t('downloads.removeTitle')} onClose={onCancel} width="sm">
      <Text variant="meta" color="text/70">
        {t('downloads.removeBody', { title: dl.title })}
      </Text>
      <ChoiceList.Root
        mode="multiple"
        size="sm"
        label={t('downloads.removeTitle')}
        value={wiped}
        onValueChange={setWiped}
      >
        <ChoiceList.Item value={DATA}>
          <ChoiceList.Label>{t('downloads.removeData')}</ChoiceList.Label>
        </ChoiceList.Item>
      </ChoiceList.Root>
      <Dialog.Actions
        onCancel={onCancel}
        cancelLabel={t('common.cancel')}
        onConfirm={() => onConfirm({ deleteData: wiped.includes(DATA) })}
        confirmLabel={t('downloads.removeConfirm')}
        busy={busy}
      />
    </Dialog.Root>
  );
}
