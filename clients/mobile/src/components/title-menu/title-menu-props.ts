import type { TitleMenuProps } from '@kromatv/app';
import type { HeldLift } from '@kromatv/ui/kit';
import type { MenuTitle } from './menu-title';

/** What the phone's title menu takes: the app's slot, an episode too, and what
 *  the system lifts the tile on, the ground of the page by default. */
export interface PhoneTitleMenuProps {
  title: MenuTitle;
  children: TitleMenuProps['children'];
  lift?: HeldLift;
}
