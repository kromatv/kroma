// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { NavItem } from '#web/shared/ui/navigation/nav-item.component';
import { showInSidebar } from '#web/shared/ui/navigation/sidebar-room.fixture';

afterEach(cleanup);

const row = (name: string) => screen.getByRole('link', { name });

describe('<NavItem>', () => {
  it('is a real link to its page', async () => {
    await showInSidebar(<NavItem to="/movies">Movies</NavItem>);

    expect(row('Movies').tagName).toBe('A');
    expect(row('Movies').getAttribute('href')).toBe('/movies');
  });

  it('is current on its page and on a page under it', async () => {
    await showInSidebar(<NavItem to="/admin/users">Users</NavItem>, { path: '/admin/users/42' });

    expect(row('Users').getAttribute('aria-current')).toBe('page');
  });

  it('is current on its own page only when exact', async () => {
    await showInSidebar(
      <NavItem to="/admin" exact>
        Dashboard
      </NavItem>,
      { path: '/admin/logs' },
    );

    expect(row('Dashboard').getAttribute('aria-current')).toBeNull();
  });

  it('is not current on another page', async () => {
    await showInSidebar(<NavItem to="/movies">Movies</NavItem>, { path: '/shows' });

    expect(row('Movies').getAttribute('aria-current')).toBeNull();
  });
});
