import { useBreakpoint } from '@kromatv/ui/kit';
import { useRouterState } from '@tanstack/react-router';
import { useState } from 'react';
import { z } from 'zod';
import { tryStorage } from '#web/shared/lib/device/try-storage';

const KEY = 'kroma:sidebar';

const Stance = z.enum(['open', 'folded']);

const stored = () => tryStorage(() => Stance.parse(localStorage.getItem(KEY)));

function useColumn() {
  const step = useBreakpoint();
  const [choice, setChoice] = useState(stored);
  const onOpenChange = (next: boolean) => {
    const stance = next ? 'open' : 'folded';
    setChoice(stance);
    tryStorage(() => localStorage.setItem(KEY, stance));
  };
  const open = choice === null ? step === 'lg' || step === 'tv' : choice === 'open';
  return { open, onOpenChange };
}

function useSheet() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [sheet, setSheet] = useState({ open: false, at: pathname });
  if (sheet.at !== pathname) {
    setSheet({ open: false, at: pathname });
  }
  const onSheetOpenChange = (open: boolean) => setSheet({ open, at: pathname });
  return { sheetOpen: sheet.open, onSheetOpenChange };
}

/**
 * The `<Sidebar.Root>` state the catalogue and the console share. Whether the
 * column stands open is remembered on this device: until it is folded or opened
 * once, it stands open on a desktop and folded on a tablet. The sheet a phone
 * opens closes on any change of page, a press of a menu entry included.
 */
export function useSidebarOpen() {
  return { ...useColumn(), ...useSheet() };
}
