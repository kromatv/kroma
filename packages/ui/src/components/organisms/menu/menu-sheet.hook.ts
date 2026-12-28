import type { ComponentType } from 'react';
import { useBreakpoint } from '#ui/core';
import { useInsideFocusScope } from '#ui/lib/focus/focus-presence';
import { useKitSettings } from '#ui/lib/kit-settings';
import type { SlidingSheetProps } from '#ui/lib/surface/sliding-sheet';
import { useWayOut } from '#ui/lib/surface/way-out';
import { MenuDrawer } from './menu-drawer.component';

/** The sheet a menu opens in on a phone's width: the app's own, else the kit's
 *  for one a finger holds. Null where a dialog draws it: under a remote, on a
 *  wide window, and in a surface the app's sheet would open behind. */
export function useMenuSheet({
  held,
}: Readonly<{ held: boolean }>): ComponentType<SlidingSheetProps> | null {
  const { sheet } = useKitSettings();
  const driven = useInsideFocusScope();
  const nested = useWayOut().onClose !== undefined;
  const phone = useBreakpoint() === 'base';
  if (driven || !phone) {
    return null;
  }
  const own = nested ? null : sheet;
  return own ?? (held ? MenuDrawer : null);
}
