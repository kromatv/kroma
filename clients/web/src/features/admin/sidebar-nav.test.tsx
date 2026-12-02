// @vitest-environment jsdom
import type { ModuleNav } from '@kromatv/module-sdk';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSidebarNav } from '#web/features/admin/sidebar-nav.component';
import { showInSidebar } from '#web/shared/ui/sidebar-room.fixture';

interface Held {
  permissions: string[];
  available: boolean;
  modules: ModuleNav[];
}

const hold = vi.hoisted(() => {
  const held: Held = { permissions: [], available: false, modules: [] };
  return held;
});
vi.mock('#web/shared/lib/auth', () => ({
  useAuth: () => ({ user: { permissions: hold.permissions }, client: { admin: {} } }),
}));
vi.mock('#web/features/admin/hooks', () => ({
  usePoll: () => ({ data: { available: hold.available } }),
}));
vi.mock('#web/modules/module-host-provider.component', () => ({
  useModuleNavAll: () => hold.modules,
}));

const EVERY_CAP = [
  'users.manage',
  'library.manage',
  'settings.manage',
  'requests.manage',
  'reports.manage',
];

beforeEach(() => {
  hold.permissions = EVERY_CAP;
  hold.available = false;
  hold.modules = [];
});
afterEach(cleanup);

const section = (name: string) => screen.getByRole('button', { name });
const page = (name: string) => screen.queryByRole('link', { name });

describe('the console sidebar', () => {
  it('leads with the dashboard, then a row for each section', async () => {
    await showInSidebar(<AdminSidebarNav />, { path: '/admin' });

    expect(page('Dashboard')?.getAttribute('aria-current')).toBe('page');
    for (const name of ['Management', 'Media', 'System', 'Maintenance']) {
      expect(section(name).getAttribute('aria-expanded')).toBe('false');
    }
  });

  it('opens the section that holds the page shown, and only that one', async () => {
    await showInSidebar(<AdminSidebarNav />, { path: '/admin/logs' });

    expect(section('Maintenance').getAttribute('aria-expanded')).toBe('true');
    expect(page('Logs')?.getAttribute('aria-current')).toBe('page');
    expect(page('Dashboard')?.getAttribute('aria-current')).toBeNull();
    expect(page('Users')).toBeNull();
  });

  it('marks the section that holds the page while folded to icons', async () => {
    await showInSidebar(<AdminSidebarNav />, { path: '/admin/logs', folded: true });

    expect(section('Maintenance').getAttribute('aria-current')).toBe('page');
    expect(section('Management').getAttribute('aria-current')).toBeNull();
  });

  it('shows what a read-only admin may open, and nothing else', async () => {
    hold.permissions = [];

    await showInSidebar(<AdminSidebarNav />, { path: '/admin/logs' });

    expect(screen.queryByRole('button', { name: 'Management' })).toBeNull();
    expect(page('Storage')).not.toBeNull();
    expect(page('Server updates')).toBeNull();
  });

  it('flags a waiting update on its page and on its closed section', async () => {
    hold.available = true;

    await showInSidebar(<AdminSidebarNav />, { path: '/admin/updates' });
    expect(screen.getAllByText('New')).toHaveLength(1);
    cleanup();
    await showInSidebar(<AdminSidebarNav />, { path: '/admin/users' });

    expect(screen.getAllByText('New')).toHaveLength(1);
    expect(section('Maintenance').getAttribute('aria-expanded')).toBe('false');
  });

  it('lists a module page under the section it names', async () => {
    hold.modules = [
      {
        moduleId: 'tv.kroma.torrents',
        to: '/admin/downloads',
        label: 'Downloads',
        section: 'acquisition',
      },
    ];

    await showInSidebar(<AdminSidebarNav />, { path: '/admin/downloads' });

    expect(section('Acquisition').getAttribute('aria-expanded')).toBe('true');
    expect(page('Downloads')?.getAttribute('aria-current')).toBe('page');
  });

  it('gathers module pages that name no known section under their own row', async () => {
    hold.modules = [{ moduleId: 'tv.kroma.notes', to: '/admin/notes', label: 'Notes' }];

    await showInSidebar(<AdminSidebarNav />, { path: '/admin/notes' });

    expect(section('Module pages').getAttribute('aria-expanded')).toBe('true');
    expect(page('Notes')).not.toBeNull();
  });
});
