import type { TileHold } from '@kromatv/app';
import type { FocusableProps } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { HeldAction } from '../../../modules/held-menu';
import type { MoreEntry } from '#mobile/components/more-actions.component';

/** One line of a held view's menu: `icon` draws it in the app, `symbol` in the
 *  system's menu. */
export interface HoldEntry extends MoreEntry {
  symbol: HeldAction['symbol'];
}

/** What a held view puts on its pressable: the long press, and its entries for a
 *  screen reader. */
export type Hold = TileHold & Pick<FocusableProps, 'a11yActions'>;

/** What a held view takes: the `name` of what it stands for, the entries of its
 *  menu, the `corner` the system's lifted preview is cut to, and its content,
 *  handed the hold to put on its pressable. */
export interface HoldMenuProps {
  name: string;
  entries: readonly HoldEntry[];
  corner: number;
  children: (hold: Hold) => ReactNode;
}
