import type { ReactNode } from 'react';

import { Box } from '#ui/components/atoms/box';
import { Spinner } from '#ui/components/atoms/spinner';

import { Toaster, type ToastOptions, type ToastPosition, type ToastSize, toast } from './toast';

export // The story's stand-in for a screen. <Toaster/> is a full-bleed layer over its
// parent, so a demo has to give it one; the app gives it the view the shell
// fills. The triggers sit in a padded sibling, never around the host.
function Screen({
  height = 340,
  position,
  size,
  children,
}: Readonly<{
  height?: number;
  position?: ToastPosition;
  size?: ToastSize;
  children: ReactNode;
}>) {
  return (
    <Box h={height} radius="xl" bg="surface1" border="border" overflow="hidden">
      <Box flex p={20} gap={12} align="flex-start" justify="center">
        {children}
      </Box>
      <Toaster position={position} size={size} inset={16} />
    </Box>
  );
}

export const POSITIONS: ToastPosition[] = [
  'top-start',
  'top-center',
  'top-end',
  'bottom-start',
  'bottom-center',
  'bottom-end',
];

export const TYPES: readonly (ToastOptions & { type: string })[] = [
  { type: 'Default', message: 'Event has been created.' },
  { type: 'Success', message: 'Event has been created.', icon: 'circle-check', tone: 'success' },
  { type: 'Info', message: 'Arrive 10 minutes before the event.', icon: 'info-circle' },
  {
    type: 'Warning',
    message: 'The event cannot start before 8:00 AM.',
    icon: 'alert-triangle',
    tone: 'accent',
  },
  {
    type: 'Error',
    message: 'The event could not be created.',
    icon: 'alert-circle',
    tone: 'danger',
  },
];

const CREATING_MS = 2000;

export function createEvent() {
  toast({ message: 'Creating event...', icon: <Spinner size={22} />, duration: CREATING_MS });
  setTimeout(() => {
    toast({ message: 'Event created.', icon: 'circle-check', tone: 'success' });
  }, CREATING_MS);
}
