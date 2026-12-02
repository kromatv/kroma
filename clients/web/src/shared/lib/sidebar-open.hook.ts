import { useBreakpoint } from '@kromatv/ui/kit';
import { useRouterState } from '@tanstack/react-router';
import { useCallback, useState } from 'react';

const KEY = 'kroma:sidebar';

type Stance = 'open' | 'folded';

function stored(): Stance | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'open' || value === 'folded' ? value : null;
  } catch {
    return null;
  }
}

function remember(stance: Stance): void {
  try {
    localStorage.setItem(KEY, stance);
  } catch {
    return;
  }
}

function useColumn() {
  const step = useBreakpoint();
  const [choice, setChoice] = useState(stored);
  const onOpenChange = useCallback((next: boolean) => {
    const stance = next ? 'open' : 'folded';
    setChoice(stance);
    remember(stance);
  }, []);
  const open = choice === null ? step === 'lg' || step === 'tv' : choice === 'open';
  return { open, onOpenChange };
}

function useSheet() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [sheet, setSheet] = useState({ open: false, at: pathname });
  if (sheet.at !== pathname) {
    setSheet({ open: false, at: pathname });
  }
  const onSheetOpenChange = useCallback(
    (open: boolean) => setSheet({ open, at: pathname }),
    [pathname],
  );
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
