import { useRef, useState } from 'react';
import type { View } from 'react-native';
import { measureAnchor, type PopoverAnchor } from './popover-menu.component';

/** Opens a `<PopoverMenu>` from where its trigger sits: `trigger` goes on the
 *  control, `open` on its press, and `menu` on the menu. */
export function usePopoverMenu() {
  const trigger = useRef<View>(null);
  const [anchor, setAnchor] = useState<PopoverAnchor | null>(null);
  return {
    trigger,
    open: () => measureAnchor(trigger.current, setAnchor),
    menu: { visible: anchor !== null, anchor, onClose: () => setAnchor(null) },
  };
}
