import { type AdminPath, type AdminTarget, targetHref } from '@kromatv/admin';

const SCREENS: Partial<Record<AdminPath, string>> = {
  '/account': '/profile-pin',
  '/admin': '/admin/dashboard',
  '/admin/ai': '/admin/ai',
  '/admin/backup': '/admin/backup',
  '/admin/general': '/admin/general',
  '/admin/history': '/admin/history',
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
