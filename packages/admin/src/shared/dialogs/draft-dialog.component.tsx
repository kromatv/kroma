import { useT } from '@kromatv/ui';
import { Dialog } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { DialogError } from '#admin/shared/dialogs/dialog-error.component';

interface DraftDialogProps {
  title: string;
  /** Whether the page holds something the server does not. */
  changed: boolean;
  busy: boolean;
  saved: boolean;
  error: string | null;
  onSave: () => void;
  onClose: () => void;
  children: ReactNode;
}

/** The form of one entry of a page that saves its entries together. Save
 *  leaves it open, for what can only be tried once saved, and closing keeps
 *  the changes for the page's own `SaveBar`. */
export function DraftDialog({
  title,
  changed,
  busy,
  saved,
  error,
  onSave,
  onClose,
  children,
}: Readonly<DraftDialogProps>) {
  const t = useT();
  return (
    <Dialog.Root open title={title} width="md" onClose={onClose}>
      {children}
      <Dialog.Footer>
        <DialogError error={error} />
        <Dialog.Actions
          onCancel={onClose}
          cancelLabel={t('common.close')}
          onConfirm={onSave}
          confirmLabel={saved ? t('common.saved') : t('common.save')}
          busy={busy}
          disabled={!changed}
        />
      </Dialog.Footer>
    </Dialog.Root>
  );
}
