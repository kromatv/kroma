// @vitest-environment jsdom
import type { ModuleNav } from '@kromatv/module-sdk';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSidebarNav } from '#web/features/admin/sidebar-nav.component';
import { showInSidebar } from '#web/shared/ui/navigation/sidebar-room.fixture';

interface Held {
  permissions: string[];
  available: boolean;
  modules: ModuleNav[];
}

const hold = vi.hoisted(() => {
  const held: Held = { permissions: [], available: false, modules: [] };
  return held;
});
vi.mock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({ user: { permissions: hold.permissions }, client: { admin: {} } }),
}));
vi.mock('@kromatv/module-sdk', async (importOriginal) => ({
  ...(await importOriginal<object>()),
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

const heading = (name: string) => screen.queryByText(name);
const page = (name: string) => screen.queryByRole('link', { name });

describe('the console sidebar', () => {
  it('leads with the dashboard, then every page under its section heading', async () => {
    await showInSidebar(<AdminSidebarNav />, { path: '/admin' });

    expect(page('Dashboard')?.getAttribute('aria-current')).toBe('page');
    for (const name of ['Management', 'Media', 'System', 'Maintenance']) {
      expect(heading(name)).not.toBeNull();
    }
    for (const name of ['Users', 'Sources', 'General', 'Logs', 'Backup']) {
      expect(page(name)).not.toBeNull();
    }
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('marks the page shown, and only that one', async () => {
    await showInSidebar(<AdminSidebarNav />, { path: '/admin/logs' });

    expect(page('Logs')?.getAttribute('aria-current')).toBe('page');
    expect(page('Dashboard')?.getAttribute('aria-current')).toBeNull();
    expect(page('Users')?.getAttribute('aria-current')).toBeNull();
  });

  it('keeps every page as an icon of its own while folded, without the headings', async () => {
    await showInSidebar(<AdminSidebarNav />, { path: '/admin/logs', folded: true });

    expect(page('Logs')?.getAttribute('aria-current')).toBe('page');
    expect(page('Users')).not.toBeNull();
    expect(heading('Maintenance')).toBeNull();
  });

  it('shows what a read-only admin may open, and nothing else', async () => {
    hold.permissions = [];

    await showInSidebar(<AdminSidebarNav />, { path: '/admin/logs' });

    expect(heading('Management')).toBeNull();
    expect(page('Storage')).not.toBeNull();
    expect(page('Server updates')).toBeNull();
  });

  it('flags a waiting update on its page, whichever page is shown', async () => {
    hold.available = true;

    await showInSidebar(<AdminSidebarNav />, { path: '/admin/users' });

    expect(screen.getAllByText('New')).toHaveLength(1);
    expect(page('Server updates')?.textContent).toContain('New');
  });

  it('lists a module page with its icon under the section it names', async () => {
    hold.modules = [
      {
        moduleId: 'tv.kroma.torrents',
        to: '/admin/downloads',
        label: 'Downloads',
        icon: 'download',
        section: 'acquisition',
      },
    ];

    await showInSidebar(<AdminSidebarNav />, { path: '/admin/downloads' });

    expect(heading('Acquisition')).not.toBeNull();
    expect(page('Downloads')?.getAttribute('aria-current')).toBe('page');
  });

  it('gathers module pages that name no known section under their own heading', async () => {
    hold.modules = [{ moduleId: 'tv.kroma.notes', to: '/admin/notes', label: 'Notes' }];

    await showInSidebar(<AdminSidebarNav />, { path: '/admin/notes' });

    expect(heading('Module pages')).not.toBeNull();
    expect(page('Notes')).not.toBeNull();
  });
});
