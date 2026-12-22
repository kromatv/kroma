import { apiErrorText } from '@kromatv/client';
import { useAsyncAction, useT } from '@kromatv/module-sdk';
import { useConfirm } from '@kromatv/ui/kit';
import { useAcquisitionApi } from './api.hook';
import type { CustomFormat } from './rules-schemas';

export function useFormatRemoval(onSaved: () => Promise<void>) {
  const t = useT();
  const confirm = useConfirm();
  const acquisition = useAcquisitionApi();
  const { busy, error, run } = useAsyncAction();

  const remove = async (format: CustomFormat) => {
    const agreed = await confirm({
      title: t('acq.formatDeleteTitle', { name: format.name }),
      message: t('acq.formatDeleteHint'),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!agreed) {
      return;
    }
    await run(
      async () => {
        await acquisition.deleteFormat(format.id);
        await onSaved();
      },
      (e) => apiErrorText(e, t('requests.actionFailed')),
    );
  };

  return { busy, error, remove };
}
