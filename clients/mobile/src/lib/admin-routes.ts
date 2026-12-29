import { type AdminPath, type AdminTarget, targetHref } from '@kromatv/admin';
import { percentDecoded } from '@kromatv/core';
import type { ConsoleLayout } from '#mobile/lib/console-layout';

const MODULE_PAGE = '/admin/m/$';
const APP_MODULE_PAGE = '/m/$';
const CONSOLE_PREFIX = '/admin/';
/** The console's own first screen: its menu on a phone. */
export const CONSOLE_INDEX: AdminPath = '/admin';
const CONSOLE_HOME = '/admin/dashboard';

const SCREENS: Partial<Record<AdminPath, string>> = {
  '/': '/',
  '/$': APP_MODULE_PAGE,
  '/account': '/profile-pin',
  '/admin': CONSOLE_HOME,
  '/admin/$': MODULE_PAGE,
  '/admin/ai': '/admin/ai',
  '/admin/backup': '/admin/backup',
  '/admin/features': '/admin/features',
  '/admin/general': '/admin/general',
  '/admin/history': '/admin/history',
  '/admin/home': '/admin/home',
  '/admin/import': '/admin/import',
  '/admin/jobs': '/admin/jobs',
  '/admin/libraries': '/admin/libraries',
  '/admin/logs': '/admin/logs',
  '/admin/modules': '/admin/modules',
  '/admin/modules/$id': '/admin/modules/$id',
  '/admin/monitoring': '/admin/monitoring',
  '/admin/monitoring/$kind/$tmdbId': '/admin/monitoring/$kind/$tmdbId',
  '/admin/network': '/admin/network',
  '/admin/notifications': '/admin/notifications',
  '/admin/performance': '/admin/performance',
  '/admin/pipeline': '/admin/pipeline',
  '/admin/reports': '/admin/reports',
  '/admin/requests/$id': '/admin/requests/$id',
  '/admin/sign-in': '/admin/sign-in',
  '/admin/storage': '/admin/storage',
  '/admin/transcoder': '/admin/transcoder',
  '/admin/updates': '/admin/updates',
  '/admin/users': '/admin/users',
  '/discover/$type/$tmdbId': '/discover/$type/$tmdbId',
  '/movies/$id': '/item/$id',
  '/shows/$id': '/show/$id',
};

const APP_SCREENS: Readonly<Record<string, string>> = {
  '/downloads': '/downloads',
  '/genres': '/genres',
  '/genres/$id': '/genre/$id',
  '/movies': '/films',
  '/my-list': '/mylist',
  '/people/$person': '/person/$person',
  '/search': '/search',
  '/shows': '/series',
  '/together/$roomId': '/together/$roomId',
  '/watch/$id': '/player/$id',
};

const NAMED_SEGMENT = /\$(\w+)/g;

const MATCHED = Object.entries({ ...SCREENS, ...APP_SCREENS })
  .filter(([path]) => !path.endsWith('/$'))
  .map(([path, screen]) => ({
    pattern: new RegExp(`^${path.replaceAll(NAMED_SEGMENT, '(?<$1>[^/]+)')}$`),
    screen,
  }));

/** Where the app takes a console link: one of its screens, or the server's web
 *  page for a console page the app does not draw yet. */
export type AdminDestination = { kind: 'screen'; href: string } | { kind: 'web'; url: string };

/** The destination of a console link on the server at `serverUrl`. */
export function adminDestination(target: AdminTarget, serverUrl: string): AdminDestination {
  const screen = SCREENS[target.to];
  return screen
    ? { kind: 'screen', href: targetHref({ ...target, to: screen }) }
    : { kind: 'web', url: `${serverUrl}${targetHref(target)}` };
}

/** The screen of the app a console link opens, with no query, or null for a
 *  page the app sends to the server's web page. */
export function screenOf(target: AdminTarget): string | null {
  const screen = SCREENS[target.to];
  return screen ? targetHref({ ...target, to: screen, search: undefined }) : null;
}

/** The screen the app counts as shown at `pathname`: the console's index is
 *  its dashboard where the menu stands beside it, and the menu itself on a
 *  phone. */
export function shownScreen(pathname: string, layout: ConsoleLayout): string {
  return layout === 'split' && pathname === CONSOLE_INDEX ? CONSOLE_HOME : pathname;
}

function decoded(groups: Record<string, string> = {}): Record<string, string> {
  return Object.fromEntries(
    Object.entries(groups).map(([name, value]) => [name, percentDecoded(value)]),
  );
}

function screenAt(pathname: string): string | null {
  for (const { pattern, screen } of MATCHED) {
    const found = pattern.exec(pathname);
    if (found) {
      return targetHref({ to: screen, params: decoded(found.groups) });
    }
  }
  return null;
}

function modulePageAt(pathname: string, modulePaths: ReadonlySet<string>): string | null {
  const inConsole = pathname.startsWith(CONSOLE_PREFIX);
  const page = pathname.slice(inConsole ? CONSOLE_PREFIX.length : 1);
  const to = inConsole ? MODULE_PAGE : APP_MODULE_PAGE;
  return modulePaths.has(page) ? targetHref({ to, params: { _splat: page } }) : null;
}

/** The destination of an address of the web app on the server at `serverUrl`,
 *  such as one a module's page navigates to: the app's screen for it, else the
 *  page a module registered at one of `modulePaths`, else the server's web
 *  page. */
export function pathDestination(
  path: string,
  serverUrl: string,
  modulePaths: ReadonlySet<string>,
): AdminDestination {
  const queryAt = path.indexOf('?');
  const pathname = queryAt < 0 ? path : path.slice(0, queryAt);
  const query = queryAt < 0 ? '' : path.slice(queryAt);
  const screen = screenAt(pathname) ?? modulePageAt(pathname, modulePaths);
  return screen
    ? { kind: 'screen', href: `${screen}${query}` }
    : { kind: 'web', url: `${serverUrl}${path}` };
}
