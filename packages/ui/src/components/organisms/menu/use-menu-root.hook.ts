import { useMemo, useRef, useState } from 'react';
import type { View } from 'react-native';
import { useControl } from '#ui/lib/control';
import type { MenuRootProps } from './menu.component';
import { type MenuPoint, type MenuState, menuControl } from './menu-context';

/** What opened the menu: its trigger, its region, or the system, which then
 *  draws the menu itself. `point` is where a cursor asked for it. */
interface MenuOrigin {
  by: 'trigger' | 'region' | 'system';
  point: MenuPoint | null;
}

const TRIGGER: MenuOrigin = { by: 'trigger', point: null };
const SYSTEM: MenuOrigin = { by: 'system', point: null };

type OpenProps = Pick<MenuRootProps, 'label' | 'open' | 'defaultOpen' | 'onOpenChange'>;

/** What a Root shares with its parts, and what last opened it. */
export function useMenuRoot({ label, ...props }: Readonly<OpenProps>) {
  const [{ open, setOpen, trigger }] = useControl(menuControl, props);
  const anchor = useRef<View>(null);
  const [origin, setOrigin] = useState(TRIGGER);
  const state = useMemo<MenuState>(() => {
    const openFrom = (next: MenuOrigin) => {
      setOrigin(next);
      return trigger();
    };
    return {
      open,
      label,
      anchor,
      setOpen,
      trigger: () => openFrom(TRIGGER),
      openAt: (point) => openFrom({ by: 'region', point }),
      showSystem: (shown) => {
        if (shown) {
          openFrom(SYSTEM);
        } else {
          setOpen(false, 'outside');
          setOrigin(TRIGGER);
        }
      },
    };
  }, [open, label, setOpen, trigger]);
  return { state, origin };
}
