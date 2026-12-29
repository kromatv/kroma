import type { AdminPath } from '@kromatv/admin';
import { describe, expect, it } from 'vitest';
import { adminDestination, pathDestination, screenOf, shownScreen } from '#mobile/lib/admin-routes';

const SERVER = 'https://media.example';
const OWN_SCREENS: AdminPath[] = [
  '/admin/ai',
  '/admin/backup',
  '/admin/features',
  '/admin/general',
  '/admin/home',
  '/admin/import',
  '/admin/jobs',
  '/admin/libraries',
  '/admin/logs',
  '/admin/modules',
  '/admin/monitoring',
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

  it('opens a followed title and a request on their own screens', () => {
    const title = adminDestination(
      { to: '/admin/monitoring/$kind/$tmdbId', params: { kind: 'show', tmdbId: '1399' } },
      SERVER,
    );
    const request = adminDestination({ to: '/admin/requests/$id', params: { id: 'r-4' } }, SERVER);

    expect(title).toEqual({ kind: 'screen', href: '/admin/monitoring/show/1399' });
    expect(request).toEqual({ kind: 'screen', href: '/admin/requests/r-4' });
  });

  it('carries the tab and view a link to the library names onto its screen', () => {
    const library = adminDestination(
      { to: '/admin/monitoring', search: { tab: 'requests', view: undefined } },
      SERVER,
    );

    expect(library).toEqual({ kind: 'screen', href: '/admin/monitoring?tab=requests' });
  });

  it('opens an upcoming title on its discover screen', () => {
    const upcoming = adminDestination(
      { to: '/discover/$type/$tmdbId', params: { type: 'tv', tmdbId: '1399' } },
      SERVER,
    );

    expect(upcoming).toEqual({ kind: 'screen', href: '/discover/tv/1399' });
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
    const store = adminDestination({ to: '/admin/store' }, SERVER);

    expect(store).toEqual({ kind: 'web', url: `${SERVER}/admin/store` });
  });

  it("opens a module's console page on the console's module page screen", () => {
    const admin = adminDestination({ to: '/admin/$', params: { _splat: 'downloads' } }, SERVER);

    expect(admin).toEqual({ kind: 'screen', href: '/admin/m/downloads' });
  });

  it("opens a module's page outside the console on the app's module page screen", () => {
    const library = adminDestination({ to: '/$', params: { _splat: 'lights/scenes' } }, SERVER);

    expect(library).toEqual({ kind: 'screen', href: '/m/lights/scenes' });
  });
});

describe('pathDestination', () => {
  const PAGES = new Set(['downloads', 'lights/scenes']);

  it('opens an address the app draws on its own screen, with its query', () => {
    expect(pathDestination('/admin/users?role=admin', SERVER, PAGES)).toEqual({
      kind: 'screen',
      href: '/admin/users?role=admin',
    });
    expect(pathDestination('/movies/m%201', SERVER, PAGES)).toEqual({
      kind: 'screen',
      href: '/item/m%201',
    });
  });

  it('opens an address nobody can decode as it is written', () => {
    expect(pathDestination('/movies/%E0%A4%A', SERVER, PAGES)).toEqual({
      kind: 'screen',
      href: '/item/%25E0%25A4%25A',
    });
  });

  it.each([
    ['/', '/'],
    ['/movies', '/films'],
    ['/shows', '/series'],
    ['/my-list', '/mylist'],
    ['/genres', '/genres'],
    ['/genres/science-fiction', '/genre/science-fiction'],
    ['/people/Denis%20Villeneuve', '/person/Denis%20Villeneuve'],
    ['/search', '/search'],
    ['/downloads', '/downloads'],
    ['/watch/m1?t=90', '/player/m1?t=90'],
    ['/watch/m1?room=r1', '/player/m1?room=r1'],
    ['/together/r1', '/together/r1'],
  ])("opens the web app's %s on the app's %s", (path, href) => {
    expect(pathDestination(path, SERVER, PAGES)).toEqual({ kind: 'screen', href });
  });

  it('opens the page a module registered under the console on its module page screen', () => {
    expect(pathDestination('/admin/downloads', SERVER, PAGES)).toEqual({
      kind: 'screen',
      href: '/admin/m/downloads',
    });
  });

  it("opens the page a module registered outside the console on the app's module page", () => {
    expect(pathDestination('/lights/scenes?room=2', SERVER, PAGES)).toEqual({
      kind: 'screen',
      href: '/m/lights/scenes?room=2',
    });
  });

  it('opens any other address on the server web page', () => {
    expect(pathDestination('/admin/store?tab=themes', SERVER, PAGES)).toEqual({
      kind: 'web',
      url: `${SERVER}/admin/store?tab=themes`,
    });
  });
});

describe('screenOf', () => {
  it('is the screen a console page opens, with no query', () => {
    expect(screenOf({ to: '/admin/users', search: { q: 'ana' } })).toBe('/admin/users');
  });

  it("is the module page screen for a module's page", () => {
    expect(screenOf({ to: '/admin/$', params: { _splat: 'downloads' } })).toBe(
      '/admin/m/downloads',
    );
  });

  it('is nothing for a page the app leaves to the web', () => {
    expect(screenOf({ to: '/admin/store' })).toBeNull();
  });
});

describe('shownScreen', () => {
  it("counts the console's index as its dashboard beside the menu", () => {
    expect(shownScreen('/admin', 'split')).toBe('/admin/dashboard');
  });

  it("counts the console's index as the menu itself on a phone", () => {
    expect(shownScreen('/admin', 'stack')).toBe('/admin');
  });

  it('counts any other screen as itself', () => {
    expect(shownScreen('/admin/users', 'split')).toBe('/admin/users');
  });
});
