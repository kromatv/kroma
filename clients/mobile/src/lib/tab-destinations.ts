import type { MessageKey } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';

interface TabDestination {
  name: string;
  icon: IconName;
  title: MessageKey;
}

/** The app's top-level destinations, in the order every navigation draws them:
 *  the tab bar on a phone, the sidebar at a regular width. */
export const TABS = [
  { name: 'index', icon: 'home', title: 'nav.home' },
  { name: 'search', icon: 'search', title: 'nav.search' },
  { name: 'films', icon: 'movie', title: 'nav.films' },
  { name: 'series', icon: 'device-tv', title: 'nav.series' },
  { name: 'mylist', icon: 'bookmark', title: 'nav.myList' },
  { name: 'profile', icon: 'user-circle', title: 'nav.account' },
] as const satisfies readonly TabDestination[];

/** The destination a sidebar pins at its foot and draws as the signed-in profile. */
export const ACCOUNT_TAB = 'profile';

const ICONS: ReadonlyMap<string, IconName> = new Map(TABS.map(({ name, icon }) => [name, icon]));

/** The glyph a destination is drawn with, by its route name. */
export function tabIcon(name: string): IconName | undefined {
  return ICONS.get(name);
}

/** What the tab `name` is called, the first one where none is named yet. */
export function tabTitle(name?: string): MessageKey {
  return (TABS.find((tab) => tab.name === name) ?? TABS[0]).title;
}

/** What pressing a tab needs from the navigator: the emitter its listeners
 *  hear the press on, and the way it switches tabs. */
export interface TabPress {
  emitter: {
    emit: (event: { type: 'tabPress'; target: string; canPreventDefault: true }) => {
      defaultPrevented: boolean;
    };
  };
  navigateToTab: (routeKey: string) => void;
}

/** Presses a tab the way the navigator expects: its listeners hear the press
 *  first, and it opens unless one of them prevented that or it is already
 *  the one shown. */
export function pressTab(bar: TabPress, tab: Readonly<{ key: string; focused: boolean }>): void {
  const event = bar.emitter.emit({ type: 'tabPress', target: tab.key, canPreventDefault: true });
  if (!tab.focused && !event.defaultPrevented) {
    bar.navigateToTab(tab.key);
  }
}
