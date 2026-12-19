import type { TitleMenuProps } from '@kromatv/app';
import type { MenuTitle } from './quick-actions.hook';

/** What the phone's title menu takes: the app's slot, an episode too, and the
 *  corner `radius` the system's lifted preview is cut to, a poster's by default. */
export interface PhoneTitleMenuProps {
  title: MenuTitle;
  children: TitleMenuProps['children'];
  radius?: number;
}
