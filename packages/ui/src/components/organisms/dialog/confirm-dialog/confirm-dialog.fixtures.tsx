import { type ReactNode, useState } from 'react';

import { Box } from '#ui/components/atoms/box';

import { Button, type ButtonProps } from '#ui/components/atoms/button';

import { ConfirmDialog, type ConfirmDialogProps } from './confirm-dialog.component';

export type AskProps = Omit<ConfirmDialogProps, 'open' | 'onClose' | 'onConfirm' | 'children'> & {
  trigger: string;
  triggerVariant?: NonNullable<ButtonProps['variant']>;
  children?: ReactNode;
};

export function Ask({
  trigger,
  triggerVariant = 'outline',
  children,
  ...props
}: Readonly<AskProps>) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Box>
      <Button variant={triggerVariant} label={trigger} onPress={() => setOpen(true)} />
      <ConfirmDialog {...props} open={open} onClose={close} onConfirm={close}>
        {children}
      </ConfirmDialog>
    </Box>
  );
}
