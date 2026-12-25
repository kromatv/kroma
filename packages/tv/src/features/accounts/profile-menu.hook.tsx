import type { StoredSession } from '@kromatv/client/accounts';
import type { FocusNavHandlers } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useHeldSheet } from '#tv/shared/sheet-back.hook';
import { ProfileMenu } from './profile-menu.component';

/** The sheet a held OK slides in over a profile on the picker, to sign it out of
 * this television. Same contract as the title sheet: `open` goes to the tile's
 * `onLongPress`, and the returned `onBack` closes the sheet before the screen. */
export function useProfileMenu(onBack: FocusNavHandlers['onBack']): {
  open: (account: StoredSession) => void;
  onBack: FocusNavHandlers['onBack'];
  menu: ReactNode;
} {
  const { held, opened, close, ...sheet } = useHeldSheet<StoredSession>(onBack);
  const menu = held ? <ProfileMenu account={held} open={opened} onClose={close} /> : null;
  return { open: sheet.open, onBack: sheet.onBack, menu };
}
