import { Children, type ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Button, type ButtonProps } from '#ui/components/atoms/button';
import { ActionRow } from '#ui/components/molecules/action-row';
import { styles } from '#ui/core';
import { ClosesSurface } from '#ui/lib/surface/way-out';

interface DialogActionsProps {
  /** Dismisses the panel. Drawn to the left of the confirm, and quiet. */
  onCancel?: () => void;
  cancelLabel?: string;
  /** The panel's own action, drawn accent to the right of the cancel. A panel
   *  with nothing to confirm leaves it out and keeps its way out. */
  onConfirm?: () => void;
  /** Already resolved by the caller, so it can swap to "Saving...". */
  confirmLabel?: string;
  /** The confirm destroys something: it goes red rather than accent. The one
   *  spelling, shared with <ConfirmDialog> and `confirm()`. */
  destructive?: boolean;
  /** The confirm spins and both actions ignore presses while the work runs. */
  busy?: boolean;
  /** Disables the confirm alone: the way out stays open. */
  disabled?: boolean;
  /** Buttons of your own. Alone they are the row. Beside a cancel or a confirm
   *  they stand at the other end of it, or over it on a phone. What deletes the
   *  thing the panel edits is better as the last line of the body. */
  children?: ReactNode;
}

type CancelProps = Pick<ButtonProps, 'label' | 'onPress' | 'disabled'>;

/** The quiet button that leaves a panel, and the panel's way out. */
export function Cancel(button: Readonly<CancelProps>) {
  return (
    <>
      <ClosesSurface />
      <Button variant="ghost" {...button} />
    </>
  );
}

function cancelOf({ onCancel, cancelLabel, busy }: Readonly<DialogActionsProps>) {
  return onCancel && cancelLabel !== undefined ? (
    <Cancel key="cancel" label={cancelLabel} onPress={onCancel} disabled={busy} />
  ) : null;
}

function confirmOf(asked: Readonly<DialogActionsProps>) {
  const { onConfirm, confirmLabel, destructive, busy, disabled } = asked;
  return onConfirm && confirmLabel !== undefined ? (
    <Button
      key="confirm"
      variant={destructive ? 'danger' : 'primary'}
      label={confirmLabel}
      onPress={onConfirm}
      loading={busy}
      disabled={disabled}
    />
  ) : null;
}

/** What ends a panel, as an <ActionRow>. `<Dialog.Actions onCancel cancelLabel
 *  onConfirm confirmLabel />` is the standard one, `destructive` turns the
 *  confirm red, and children are buttons of your own. Each button is drawn only
 *  where it was asked for: a panel whose only way out is to close grows no
 *  confirm. */
function Actions({ children, ...asked }: Readonly<DialogActionsProps>) {
  const pair = Children.toArray([cancelOf(asked), confirmOf(asked)]);
  const own = Children.toArray(children);
  if (pair.length === 0 || own.length === 0) {
    return <ActionRow>{[...own, ...pair]}</ActionRow>;
  }
  return (
    <Box style={s.ends}>
      <ActionRow>{own}</ActionRow>
      <ActionRow>{pair}</ActionRow>
    </Box>
  );
}

const s = styles({ ends: { justify: 'space-between', gap: 12, '@md': { row: true } } });

export type { DialogActionsProps };
export { Actions };
