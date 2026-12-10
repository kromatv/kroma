import { describe, expect, it } from 'vitest';
import { adminDestination } from '#mobile/lib/admin-routes';

const SERVER = 'https://media.example';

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

  it('opens the reports queue on its own screen', () => {
    expect(adminDestination({ to: '/admin/reports' }, SERVER)).toEqual({
      kind: 'screen',
      href: '/admin/reports',
    });
  });

  it('opens a console page the app does not draw on the server web page', () => {
    const logs = adminDestination({ to: '/admin/logs' }, SERVER);

    expect(logs).toEqual({ kind: 'web', url: `${SERVER}/admin/logs` });
  });
});
