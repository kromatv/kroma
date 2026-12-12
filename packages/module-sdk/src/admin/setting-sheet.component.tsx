import { useT } from '@kromatv/ui';
import { Box, Dialog, Drawer, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

interface SettingSheetProps {
  open: boolean;
  label: string;
  hint?: string | null | undefined;
  onClose: () => void;
  onSave: () => void;
  actions?: ReactNode;
  children: ReactNode;
}

function SheetHeader({
  label,
  hint,
}: Readonly<{ label: string; hint?: string | null | undefined }>) {
  return (
    <>
      <Box row align="center" justify="space-between" gap={12}>
        <Text variant="h2" shrink={1} minW={0}>
          {label}
        </Text>
        <Drawer.Close />
      </Box>
      {hint ? (
        <Text variant="meta" color="textDim" mt={6}>
          {hint}
        </Text>
      ) : null}
    </>
  );
}

/** The sheet a compact screen edits one setting in: titled with its label, its
 *  hint in full, the field, and Cancel and Save. Save is the only way the
 *  draft reaches the server. */
export function SettingSheet({
  open,
  label,
  hint,
  onClose,
  onSave,
  actions,
  children,
}: Readonly<SettingSheetProps>) {
  const t = useT();
  return (
    <Drawer.Root open={open} onClose={onClose} side="bottom" title={label}>
      <Drawer.Header>
        <SheetHeader label={label} hint={hint} />
      </Drawer.Header>
      {children}
      <Drawer.Footer>
        <Dialog.Actions
          cancelLabel={t('common.cancel')}
          onCancel={onClose}
          confirmLabel={t('common.save')}
          onConfirm={onSave}
        >
          {actions}
        </Dialog.Actions>
      </Drawer.Footer>
    </Drawer.Root>
  );
}
