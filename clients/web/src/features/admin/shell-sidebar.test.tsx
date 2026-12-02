// @vitest-environment jsdom
import type { ServerInfo } from '@kromatv/client/media';
import { Box } from '@kromatv/ui/kit';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type AdminCtx, AdminContext } from '#web/features/admin/shell-context';
import { AdminMobileTopbar, AdminSidebar } from '#web/features/admin/shell-sidebar.component';
import { showRoute } from '#web/shared/ui/sidebar-room.fixture';

vi.mock('#web/features/admin/sidebar-nav.component', () => ({ AdminSidebarNav: () => null }));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const NAS: ServerInfo = {
  name: 'Living room',
  hostname: 'nas',
  version: '0.1.42',
  uptimeSec: 7200,
  online: true,
  sessions: 0,
};

const ANSWERED: AdminCtx = { serverInfo: NAS };
const WAITING: AdminCtx = { serverInfo: null };

function shell(admin: AdminCtx) {
  return (
    <AdminContext value={admin}>
      <AdminSidebar>
        <AdminMobileTopbar />
        <Box />
      </AdminSidebar>
    </AdminContext>
  );
}

describe('the console sidebar', () => {
  it('leads back to the server by its name', async () => {
    localStorage.setItem('kroma:sidebar', 'open');

    await showRoute(shell(ANSWERED), { path: '/admin' });

    expect(screen.getByRole('link', { name: 'Living room' }).getAttribute('href')).toBe('/');
  });

  it('reports the server it runs on at its foot', async () => {
    localStorage.setItem('kroma:sidebar', 'open');

    await showRoute(shell(ANSWERED), { path: '/admin' });

    expect(screen.getByText('Online')).toBeDefined();
    expect(screen.getByText('nas · v0.1.42')).toBeDefined();
    expect(screen.getByText(/^Uptime /)).toBeDefined();
  });

  it('holds its place until the server has answered', async () => {
    localStorage.setItem('kroma:sidebar', 'open');

    await showRoute(shell(WAITING), { path: '/admin' });

    expect(screen.getByRole('link', { name: 'KROMA' })).toBeDefined();
    expect(screen.getByText('…')).toBeDefined();
  });

  it('leaves the report out while folded to icons', async () => {
    localStorage.setItem('kroma:sidebar', 'folded');

    await showRoute(shell(ANSWERED), { path: '/admin' });

    expect(screen.queryByText('Online')).toBeNull();
  });

  it('pins a top bar with the menu on a phone only', async () => {
    await showRoute(shell(ANSWERED), { path: '/admin', width: 390 });

    expect(screen.getByRole('button', { name: 'Menu' })).toBeDefined();
    cleanup();
    localStorage.setItem('kroma:sidebar', 'open');
    await showRoute(shell(ANSWERED), { path: '/admin' });

    expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
  });
});
