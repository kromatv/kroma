import { useT } from '@kromatv/ui';
import { Button, Dialog } from '@kromatv/ui/kit';

interface SaveActionsProps {
  busy: boolean;
  onCancel: () => void;
  onSave: () => void;
  deleteLabel: string;
  onDelete: () => void;
  /** Keeps the save button off, as for a form missing a required field. */
  saveBlocked?: boolean;
  /** Keeps the delete button off, as for the account a person is signed in with. */
  deleteBlocked?: boolean;
}

/** An edit dialog's footer: cancel and save, and a destructive button at the
 *  other end. Every button but cancel waits while `busy`. */
export function SaveActions({
  busy,
  onCancel,
  onSave,
  deleteLabel,
  onDelete,
  saveBlocked = false,
  deleteBlocked = false,
}: Readonly<SaveActionsProps>) {
  const t = useT();
  return (
    <Dialog.Actions
      onCancel={onCancel}
      cancelLabel={t('common.cancel')}
      onConfirm={onSave}
      confirmLabel={busy ? t('common.saving') : t('common.save')}
      busy={busy}
      disabled={saveBlocked}
    >
      <Button
        variant="dangerGhost"
        size="sm"
        label={deleteLabel}
        onPress={onDelete}
        disabled={busy || deleteBlocked}
      />
    </Dialog.Actions>
  );
}
