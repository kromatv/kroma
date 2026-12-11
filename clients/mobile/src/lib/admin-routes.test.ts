import type { AdminPath } from '@kromatv/admin';
import { describe, expect, it } from 'vitest';
import { adminDestination } from '#mobile/lib/admin-routes';

const SERVER = 'https://media.example';
const OWN_SCREENS: AdminPath[] = [
  '/admin/ai',
  '/admin/backup',
  '/admin/general',
  '/admin/import',
  '/admin/jobs',
  '/admin/libraries',
  '/admin/logs',
  '/admin/modules',
  '/admin/network',
  '/admin/notifications',
  '/admin/performance',
  '/admin/pipeline',
  '/admin/reports',
  '/admin/sign-in',
  '/admin/storage',
  '/admin/transcoder',
  '/admin/updates',
  '/admin/users',
];

describe('adminDestination', () => {
  it('opens a title on its own detail screen', () => {
    const movie = adminDestination({ to: '/movies/$id', params: { id: 'm-1' } }, SERVER);
    const show = adminDestination({ to: '/shows/$id', params: { id: 's-2' } }, SERVER);

    expect(movie).toEqual({ kind: 'screen', href: '/item/m-1' });
    expect(show).toEqual({ kind: 'screen', href: '/show/s-2' });
  });

  it('opens the dashboard on its own screen, under the console menu', () => {
    expect(adminDestination({ to: '/admin' }, SERVER)).toEqual({
      kind: 'screen',
      href: '/admin/dashboard',
    });
  });

  it('carries the filters a link to the history names onto its screen', () => {
    const history = adminDestination(
      { to: '/admin/history', search: { user: 'u-7', range: undefined } },
      SERVER,
    );

    expect(history).toEqual({ kind: 'screen', href: '/admin/history?user=u-7' });
  });

  it.each(OWN_SCREENS)('opens %s on its own screen', (path) => {
    expect(adminDestination({ to: path }, SERVER)).toEqual({ kind: 'screen', href: path });
  });

  it('sends the step that sets a PIN to the profile lock screen', () => {
    const pin = adminDestination({ to: '/account', search: { pin: 'set' } }, SERVER);

    expect(pin).toEqual({ kind: 'screen', href: '/profile-pin?pin=set' });
  });

  it('opens a module on its own screen', () => {
    const module = adminDestination(
      { to: '/admin/modules/$id', params: { id: 'tv.kroma.vpn' } },
      SERVER,
    );

    expect(module).toEqual({ kind: 'screen', href: '/admin/modules/tv.kroma.vpn' });
  });

  it('opens a console page the app does not draw on the server web page', () => {
    const monitoring = adminDestination({ to: '/admin/monitoring' }, SERVER);

    expect(monitoring).toEqual({ kind: 'web', url: `${SERVER}/admin/monitoring` });
  });
});
