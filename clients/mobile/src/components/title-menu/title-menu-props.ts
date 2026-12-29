import type { TitleMenuProps } from '@kromatv/app';
import type { MenuTitle } from './menu-title';

/** What the phone's title menu takes: the app's slot, for an episode too. */
export interface PhoneTitleMenuProps extends Omit<TitleMenuProps, 'title'> {
  title: MenuTitle;
}
