// @vitest-environment jsdom
import type { ModuleNav } from '@kromatv/module-sdk';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppSidebar, MobileTopbar } from '#web/features/catalog/sidebar.component';
import { showRoute } from '#web/shared/ui/sidebar-room.fixture';

interface Held {
  user: { permissions: string[]; kids: boolean };
  modules: ModuleNav[];
  playing: boolean;
}

const hold = vi.hoisted(() => {
  const held: Held = { user: { permissions: [], kids: false }, modules: [], playing: false };
  return held;
});
vi.mock('#web/shared/lib/auth', () => ({ useAuth: () => ({ user: hold.user }) }));
vi.mock('#web/modules/module-host-provider.component', () => ({
  useModuleNav: () => hold.modules,
}));
vi.mock('#web/shared/lib/player-shown.hook', () => ({ usePlayerShown: () => hold.playing }));
vi.mock('#web/features/catalog/sidebar-account.component', () => ({ UserChip: () => null }));
vi.mock('#web/features/catalog/sidebar-version.component', () => ({ SidebarVersion: () => null }));
vi.mock('#web/features/catalog/whats-new-link.component', () => ({ WhatsNewLink: () => null }));
vi.mock('#web/features/catalog/server-update-notice.component', () => ({
  ServerUpdateNotice: () => null,
  ServerUpdateIndicator: () => null,
}));

beforeEach(() => {
  hold.user = { permissions: [], kids: false };
  hold.modules = [];
  hold.playing = false;
  localStorage.setItem('kroma:sidebar', 'open');
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

const shell = (
  <AppSidebar>
    <MobileTopbar />
  </AppSidebar>
);

const page = (name: string) => screen.queryByRole('link', { name });

describe('the catalogue sidebar', () => {
  it('lists the catalogue, your list and the pages around them', async () => {
    await showRoute(shell, { path: '/movies' });

    for (const name of ['Home', 'Search', 'Series', 'Genres', 'My list', 'About']) {
      expect(page(name)).not.toBeNull();
    }
    expect(page('Movies')?.getAttribute('aria-current')).toBe('page');
  });

  it.each([
    { caps: [], shown: [], hidden: ['My requests', 'Invite a user', 'Server'] },
    { caps: ['requests.create'], shown: ['My requests'], hidden: ['Invite a user', 'Server'] },
    { caps: ['users.manage'], shown: ['Invite a user', 'Server'], hidden: ['My requests'] },
    { caps: ['library.manage'], shown: ['Server'], hidden: ['Invite a user'] },
  ])('shows a viewer holding $caps only the pages those open', async ({ caps, shown, hidden }) => {
    hold.user = { permissions: caps, kids: false };

    await showRoute(shell);

    for (const name of shown) {
      expect(page(name)).not.toBeNull();
    }
    for (const name of hidden) {
      expect(page(name)).toBeNull();
    }
  });

  it('keeps a kids profile to the catalogue and its own list', async () => {
    hold.user = { permissions: ['users.manage'], kids: true };

    await showRoute(shell);

    expect(page('My list')).not.toBeNull();
    expect(page('About')).toBeNull();
    expect(page('Server')).toBeNull();
  });

  it('lists the pages a module adds to the library', async () => {
    hold.modules = [{ moduleId: 'tv.kroma.torrents', to: '/downloads', label: 'Downloads' }];

    await showRoute(shell);

    expect(page('Downloads')?.getAttribute('href')).toBe('/downloads');
  });

  it('draws no top bar beside the column', async () => {
    await showRoute(shell);

    expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
  });

  it('pins a top bar with the menu and the way home on a phone', async () => {
    await showRoute(shell, { width: 390 });

    expect(screen.getByRole('button', { name: 'Menu' })).toBeDefined();
    expect(page('KROMA')?.getAttribute('href')).toBe('/');
  });

  it('stands aside while the player fills the window', async () => {
    hold.playing = true;

    await showRoute(shell, { path: '/watch/1' });

    expect(screen.queryByRole('navigation')).toBeNull();
    expect(page('Home')).toBeNull();
  });

  it('pins no top bar over the player on a phone', async () => {
    hold.playing = true;

    await showRoute(shell, { path: '/watch/1', width: 390 });

    expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
  });
});
