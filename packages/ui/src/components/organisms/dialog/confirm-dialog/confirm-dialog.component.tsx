import type { ReactNode } from 'react';
import { Button } from '#ui/components/atoms/button';
import { Dialog, type DialogRootProps } from '#ui/components/organisms/dialog/dialog.component';
import { Cancel } from '#ui/components/organisms/dialog/dialog-actions.component';

interface ConfirmDialogProps extends DialogRootProps {
  /** What the question needs beyond its words: a `<Dialog.Media>` heads the
   *  header, anything else is the body above the answers. */
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  destructive?: boolean;
}

/** A whole yes/no panel: a question, and a pair of full-size buttons with the
 *  ring already on the answer. `useConfirm()` supplies the function that raises one for this app root. */
function ConfirmDialog({
  confirmLabel,
  cancelLabel,
  onConfirm,
  destructive = false,
  children,
  ...dialog
}: Readonly<ConfirmDialogProps>) {
  return (
    <Dialog.Root {...dialog}>
      {children}
      <Dialog.Footer>
        <Dialog.Actions>
          <Cancel label={cancelLabel} onPress={dialog.onClose} />
          <Button
            variant={destructive ? 'danger' : 'primary'}
            label={confirmLabel}
            onPress={onConfirm}
            autoFocus
          />
        </Dialog.Actions>
      </Dialog.Footer>
    </Dialog.Root>
  );
}

export type { ConfirmDialogProps };
export { ConfirmDialog };
