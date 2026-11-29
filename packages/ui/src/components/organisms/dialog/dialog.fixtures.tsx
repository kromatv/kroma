import { type ReactNode, useState } from 'react';

import { Box } from '#ui/components/atoms/box';

import { Button } from '#ui/components/atoms/button';

import { Text } from '#ui/components/atoms/text';

import { Dialog, type DialogRootProps } from './dialog.component';

export type DemoProps = Omit<DialogRootProps, 'open' | 'onClose' | 'children'>;

export function Demo({
  panel,
  trigger = 'Open',
  ...props
}: Readonly<DemoProps & { panel: (close: () => void) => ReactNode; trigger?: string }>) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Box>
      <Button variant="outline" label={trigger} onPress={() => setOpen(true)} />
      <Dialog.Root {...props} open={open} onClose={close}>
        {panel(close)}
      </Dialog.Root>
    </Box>
  );
}

export const LOREM =
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.';

export function LoremParagraphs() {
  return Array.from({ length: 10 }, (_, index) => (
    <Text key={`lorem-${index}`} color="textMuted">
      {LOREM}
    </Text>
  ));
}
