// @vitest-environment jsdom

import { type Permission, User } from '@kromatv/client/accounts';
import {
  type ModuleHostState,
  type ModuleNav,
  ModuleHostStateProvider,
  NO_MODULE_HOST,
} from '@kromatv/module-sdk';
import { inScrollBand } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';
import { ConsoleMenu } from '#admin/app/console-menu.component';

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

interface Shown {
  nav?: ModuleNav[];
  shown?: string;
  reveal?: (anchor: { current: unknown }) => void;
}

function menu(
  permissions: readonly Permission[],
  { nav = [], shown = '/', reveal = vi.fn() }: Shown = {},
) {
  render(
    inScrollBand(
      <ConsoleStage user={member(permissions)} shown={shown}>
        <ModuleHostStateProvider value={hostWith(nav)}>
          <ConsoleMenu />
        </ModuleHostStateProvider>
      </ConsoleStage>,
      reveal,
    ),
  );
}

const rowOf = (name: string) => screen.getByText(name).closest('a');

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
    menu(['settings.manage'], { nav: [DOWNLOADS] });

    const row = screen.getByText('Downloads').closest('a');

    expect(screen.getByText('Acquisition')).toBeTruthy();
    expect(row?.getAttribute('href')).toBe('/admin/downloads');
  });

  it('lists the module pages no group takes under a heading of their own', () => {
    menu(['settings.manage'], { nav: [LIGHTS] });

    const row = screen.getByText('Lights').closest('a');

    expect(screen.getByText('Module pages')).toBeTruthy();
    expect(row?.getAttribute('href')).toBe('/lights');
  });

  it('marks the page being shown as current, and no other', () => {
    menu(['users.manage'], { shown: '/admin/users' });

    expect(rowOf('Users')?.getAttribute('aria-current')).toBe('page');
    expect(rowOf('Watch history')?.getAttribute('aria-current')).toBeNull();
    expect(rowOf('Dashboard')?.getAttribute('aria-current')).toBeNull();
  });

  it('marks the page a page under it belongs to', () => {
    menu(['settings.manage'], { shown: '/admin/modules/tv.kroma.torrents' });

    expect(rowOf('Modules')?.getAttribute('aria-current')).toBe('page');
  });

  it('marks the dashboard on its own page only', () => {
    menu(['settings.manage'], { shown: '/admin' });

    expect(rowOf('Dashboard')?.getAttribute('aria-current')).toBe('page');
    expect(rowOf('General')?.getAttribute('aria-current')).toBeNull();
  });

  it("marks a module's page while it is shown", () => {
    menu(['settings.manage'], { nav: [DOWNLOADS], shown: '/admin/downloads' });

    expect(rowOf('Downloads')?.getAttribute('aria-current')).toBe('page');
    expect(rowOf('Dashboard')?.getAttribute('aria-current')).toBeNull();
  });

  it('marks nothing on a page the menu does not list', () => {
    menu(['settings.manage'], { shown: '/admin/requests/7' });

    expect(document.querySelector('[aria-current]')).toBeNull();
  });

  it('asks the band it scrolls in to show the current row', () => {
    const reveal = vi.fn();

    menu(['settings.manage'], { shown: '/admin/performance', reveal });

    expect(reveal).toHaveBeenCalledTimes(1);
    expect(reveal.mock.lastCall?.[0]?.current).toBe(rowOf('Performance'));
  });

  it('asks nothing of the band when no row is current', () => {
    const reveal = vi.fn();

    menu(['settings.manage'], { shown: '/admin/requests/7', reveal });

    expect(reveal).not.toHaveBeenCalled();
  });
});
