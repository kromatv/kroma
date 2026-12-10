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

  it('opens the dashboard on the console screen', () => {
    expect(adminDestination({ to: '/admin' }, SERVER)).toEqual({ kind: 'screen', href: '/admin' });
  });

  it('opens a console page the app does not draw on the server web page', () => {
    const history = adminDestination(
      { to: '/admin/history', search: { user: 'u-7', range: undefined } },
      SERVER,
    );

    expect(history).toEqual({ kind: 'web', url: `${SERVER}/admin/history?user=u-7` });
  });
});
