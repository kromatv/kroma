import type { StoredSession } from '@kromatv/client/accounts';
import type { FocusNavHandlers } from '@kromatv/ui/kit';
import { type ReactNode, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useSheetBack } from '#tv/shared/sheet-back.hook';
import { ProfileMenu } from './profile-menu.component';

/** The sheet a held OK slides in over a profile on the picker, to sign it out of
 * this television. Same contract as the title sheet: `open` goes to the tile's
 * `onLongPress`, and the returned `onBack` closes the sheet before the screen. */
export function useProfileMenu(onBack: FocusNavHandlers['onBack']): {
  open: (account: StoredSession) => void;
  onBack: FocusNavHandlers['onBack'];
  menu: ReactNode;
} {
  const [account, setAccount] = useState<StoredSession | null>(null);
  const [opened, setOpened] = useState(false);
  const shown = useRef(false);
  useLayoutEffect(() => {
    shown.current = opened;
  });
  const open = (held: StoredSession) => {
    setAccount(held);
    setOpened(true);
  };
  const close = useCallback(() => setOpened(false), []);
  const back = useSheetBack(shown, onBack);
  const menu = account ? <ProfileMenu account={account} open={opened} onClose={close} /> : null;
  return { open, onBack: back, menu };
}
