import { useT } from '@kromatv/module-sdk';
import { useConfirm } from '@kromatv/ui/kit';

/** Asks whether to delete something, and answers true only on a yes. */
export function useDeleteQuestion() {
  const t = useT();
  const confirm = useConfirm();
  return (title: string, message: string) =>
    confirm({
      title,
      message,
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
}
