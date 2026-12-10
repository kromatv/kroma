// @vitest-environment jsdom

import { type Permission, User } from '@kromatv/client/accounts';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ConsoleStage } from '#admin/console.fixture';
import { ConsoleMenu } from '#admin/console-menu.component';

afterEach(cleanup);

const member = (permissions: readonly Permission[]) =>
  User.parse({
    id: 'u-1',
    email: 'member@example.test',
    username: 'member',
    permissions,
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  });

function menu(permissions: readonly Permission[]) {
  render(
    <ConsoleStage user={member(permissions)}>
      <ConsoleMenu />
    </ConsoleStage>,
  );
}

describe('the console menu', () => {
  it('lists every group to an account that may run the whole server', () => {
    menu(['users.manage', 'library.manage', 'settings.manage', 'reports.manage']);

    expect(screen.getByText('Dashboard')).toBeTruthy();
    expect(screen.getByText('Users')).toBeTruthy();
    expect(screen.getByText('Sources')).toBeTruthy();
    expect(screen.getByText('Modules')).toBeTruthy();
    expect(screen.getByText('Logs')).toBeTruthy();
  });

  it('leaves out the pages a narrower right does not reach', () => {
    menu(['reports.manage']);

    expect(screen.getByText('Reports')).toBeTruthy();
    expect(screen.queryByText('Users')).toBeNull();
    expect(screen.queryByText('Modules')).toBeNull();
  });

  it('makes each row a link to the page it names', () => {
    menu(['users.manage']);

    const row = screen.getByText('Watch history').closest('a');

    expect(row?.getAttribute('href')).toBe('/admin/history');
  });
});
