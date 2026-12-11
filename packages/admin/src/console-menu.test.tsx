// @vitest-environment jsdom

import { type Permission, User } from '@kromatv/client/accounts';
import {
  type ModuleHostState,
  type ModuleNav,
  ModuleHostStateProvider,
  NO_MODULE_HOST,
} from '@kromatv/module-sdk';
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

function hostWith(nav: ModuleNav[]): ModuleHostState {
  return { ...NO_MODULE_HOST, nav };
}

function menu(permissions: readonly Permission[], nav: ModuleNav[] = []) {
  render(
    <ConsoleStage user={member(permissions)}>
      <ModuleHostStateProvider value={hostWith(nav)}>
        <ConsoleMenu />
      </ModuleHostStateProvider>
    </ConsoleStage>,
  );
}

const DOWNLOADS: ModuleNav = {
  moduleId: 'tv.kroma.torrents',
  to: '/admin/downloads',
  label: 'Downloads',
  icon: 'download',
  section: 'acquisition',
};

const LIGHTS: ModuleNav = { moduleId: 'tv.kroma.lights', to: '/lights', label: 'Lights' };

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

  it("lists a module's page in the group it names, as a link to its page", () => {
    menu(['settings.manage'], [DOWNLOADS]);

    const row = screen.getByText('Downloads').closest('a');

    expect(screen.getByText('Acquisition')).toBeTruthy();
    expect(row?.getAttribute('href')).toBe('/admin/downloads');
  });

  it('lists the module pages no group takes under a heading of their own', () => {
    menu(['settings.manage'], [LIGHTS]);

    const row = screen.getByText('Lights').closest('a');

    expect(screen.getByText('Module pages')).toBeTruthy();
    expect(row?.getAttribute('href')).toBe('/lights');
  });
});
