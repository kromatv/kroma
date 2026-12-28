import { ConfirmDialog } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';

interface RemoveDialogProps {
  title: string;
  description: string;
  onClose(): void;
  onConfirm(): void;
}

/** Asks before something the phone keeps is taken off it. */
export function RemoveDialog(props: Readonly<RemoveDialogProps>) {
  const t = useT();
  return (
    <ConfirmDialog
      {...props}
      open
      width="sm"
      destructive
      confirmLabel={t('common.remove')}
      cancelLabel={t('common.cancel')}
    />
  );
}
