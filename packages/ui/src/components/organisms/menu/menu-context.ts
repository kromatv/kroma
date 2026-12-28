import { createContext, type RefObject, useContext } from 'react';
import type { View } from 'react-native';
import type { AnchorRect } from '#ui/lib/popup/anchor';
import { type ChangeDetails, type ControlOf, defineControl, type ReasonOf } from '#ui/lib/control';
import { partContext } from '#ui/lib/parts/part-context';
import type { AnchorSide } from '#ui/lib/popup/place-beside';
import { useRequiredContext } from '#ui/lib/parts/required-context.hook';
import type { SurfacePresentation } from '#ui/lib/surface/surface-presentation.hook';
import type { ChoiceSpec } from './menu-choice';
import type { MenuLevel } from './menu-tree';

const menuControl = defineControl('menu', {
  state: { open: false },
  actions: { trigger: () => ({ open: true }) },
  reasons: ['select', 'outside', 'escape', 'back'],
});

/** Why the menu opened or closed. `set` is a setter called without a reason,
 *  which is what a developer tool's call carries. */
type MenuOpenReason = ReasonOf<typeof menuControl>;

/** Why the menu closed. `back` is the remote's Back button (and, in a browser
 *  TV shell, the key it arrives as). */
type MenuDismissReason = Exclude<MenuOpenReason, 'trigger' | 'set'>;

type MenuOpenDetails = ChangeDetails<MenuOpenReason>;

type MenuPoint = { box: AnchorRect; side: AnchorSide };

type MenuState = Pick<ControlOf<typeof menuControl>, 'open' | 'setOpen' | 'trigger'> & {
  label: string | undefined;
  anchor: RefObject<View | null>;
  openAt: (point: MenuPoint | null) => void;
  /** Says the system opened or closed its own menu for the region. */
  showSystem: (open: boolean) => void;
};

const [MenuContext, useMenu] = partContext<MenuState>('Menu.Root');

/** The menu as it was written, for a region whose menu the system draws. */
interface MenuTree {
  level: MenuLevel;
  choices: readonly ChoiceSpec[];
  presentation: SurfacePresentation;
}

const [MenuTreeContext, useMenuTree] = partContext<MenuTree>('Menu.Root');

interface MenuRowState {
  presentation: 'panel' | 'dialog' | 'sheet';
  nativeID?: string;
  active: boolean;
  entry?: boolean;
  /** Whether the keys put the highlight here rather than a cursor sweeping
   *  past: the ring is the keyboard's, the wash is the pointer's. */
  keyed?: boolean;
  inset: boolean;
  choice?: { checked: boolean; multiple: boolean };
  expanded?: boolean;
  host?: (node: View | null) => void;
  onHoverIn?: () => void;
  /** Closes the menu and runs the item's `onSelect`, in that order. The
   *  keyboard fires the same one. */
  fire: () => void;
}

const MenuRowContext = createContext<MenuRowState | null>(null);

function useMenuRow(part: string): MenuRowState {
  return useRequiredContext(MenuRowContext, `<Menu.${part}> must be a direct child of <Menu.Root>`);
}

function useOptionalMenuRow(): MenuRowState | null {
  return useContext(MenuRowContext);
}

export type {
  MenuDismissReason,
  MenuOpenDetails,
  MenuOpenReason,
  MenuPoint,
  MenuRowState,
  MenuState,
  MenuTree,
};
export {
  MenuContext,
  MenuRowContext,
  MenuTreeContext,
  menuControl,
  useMenu,
  useMenuRow,
  useMenuTree,
  useOptionalMenuRow,
};
