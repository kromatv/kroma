// @vitest-environment jsdom

import { type ModuleNav, ModuleHostStateProvider, NO_MODULE_HOST } from '@kromatv/module-sdk';
import { Sidebar } from '@kromatv/ui/kit';
import { layout, onScreen } from '@kromatv/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const ADULT = { id: 'u1', username: 'Ana', email: 'ana@kroma.tv', kids: false };
const KID = { id: 'kid', username: 'Léo', email: 'kids-kid@kroma.invalid', kids: true };
const ADMIN = { ...ADULT, permissions: ['library.manage'] };

const LIGHTS: ModuleNav = {
  moduleId: 'tv.kroma.lights',
  to: '/lights',
  label: 'Lights',
  icon: 'lights',
  section: 'library',
};
const DOWNLOADS: ModuleNav = {
  moduleId: 'tv.kroma.torrents',
  to: '/admin/downloads',
  label: 'Downloads',
  section: 'acquisition',
};
const PHONE = { width: 390, height: 844 };
const TABLET = { width: 1180, height: 820 };

const app = vi.hoisted(() => ({
  user: { id: 'u1', username: 'Ana', email: 'ana@kroma.tv', kids: false },
  push: vi.fn(),
  switchProfile: vi.fn(),
  signOut: vi.fn(),
  downloads: { entries: [''].slice(1), totalBytes: 0 },
}));

vi.mock('expo-router', () => ({ useRouter: () => ({ push: app.push }) }));
vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).reanimatedStub,
);
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/downloads', () => ({ useDownloads: () => app.downloads }));
vi.mock('#mobile/lib/session', () => ({
  useSession: () => ({ user: app.user, switchProfile: app.switchProfile, signOut: app.signOut }),
  useClient: () => ({ media: { artwork: { resolve: () => null } } }),
}));
vi.mock('#mobile/components/avatar.component', () => ({ Avatar: () => null }));

const { default: Profile } = await import('../app/(app)/(tabs)/profile');

function showProfile(nav: ModuleNav[] = [], room = PHONE) {
  const view = render(
    onScreen(
      <ModuleHostStateProvider value={{ ...NO_MODULE_HOST, nav }}>
        <Sidebar.Root collapsible="rail">
          <Profile />
        </Sidebar.Root>
      </ModuleHostStateProvider>,
    ),
  );
  const measured = [...view.container.querySelectorAll('div')].find(
    (node) => Reflect.get(node, '__reactLayoutHandler') !== undefined,
  );
  layout(measured ?? view.container, room);
}

afterEach(() => {
  cleanup();
  app.user = ADULT;
  app.downloads = { entries: [], totalBytes: 0 };
  vi.clearAllMocks();
});

describe('the account tab', () => {
  it('gives a profile its lock, pairing a television and signing out', () => {
    showProfile();

    expect(screen.getByText('account.profileLock')).toBeTruthy();
    expect(screen.getByText('connect.title')).toBeTruthy();
    expect(screen.getByText('auth.logout')).toBeTruthy();
  });

  it('leaves a Kids session switching profile as its one way out', () => {
    app.user = KID;

    showProfile();

    expect(screen.getByText('nav.changeProfile')).toBeTruthy();
    expect(screen.queryByText('account.profileLock')).toBeNull();
    expect(screen.queryByText('connect.title')).toBeNull();
    expect(screen.queryByText('auth.logout')).toBeNull();
  });

  it('shows a profile its address under its name', () => {
    showProfile();

    expect(screen.getByText('ana@kroma.tv')).toBeTruthy();
  });

  it('offers an account with an admin right the server console', () => {
    app.user = ADMIN;

    showProfile();

    expect(screen.getByText('nav.server')).toBeTruthy();
  });

  it('offers an account with no admin right no server console', () => {
    showProfile();

    expect(screen.queryByText('nav.server')).toBeNull();
  });

  it('shows a Kids session no address, since its own is only a placeholder', () => {
    app.user = KID;

    showProfile();

    expect(screen.getByText('Léo')).toBeTruthy();
    expect(screen.queryByText('kids-kid@kroma.invalid')).toBeNull();
  });

  it('lists on a phone the pages modules add outside the console', () => {
    showProfile([DOWNLOADS, LIGHTS]);

    expect(screen.getByText('Lights')).toBeTruthy();
    expect(screen.queryByText('Downloads')).toBeNull();
  });

  it("opens a module's page on its own screen", () => {
    showProfile([LIGHTS]);

    fireEvent.click(screen.getByText('Lights'));

    expect(app.push).toHaveBeenCalledWith('/m/lights');
  });

  it('leaves the pages modules add to the sidebar where one stands beside the tab', () => {
    showProfile([LIGHTS], TABLET);

    expect(screen.queryByText('Lights')).toBeNull();
  });

  it.each([
    ['account.profileLock', '/profile-pin'],
    ['offline.downloads', '/downloads'],
    ['connect.title', '/connect-device'],
    ['nav.settings', '/settings'],
    ['nav.server', '/admin'],
    ['Ana', '/edit-profile'],
  ])('opens from %s the page %s', (row, page) => {
    app.user = ADMIN;
    showProfile();

    fireEvent.click(screen.getByText(row));

    expect(app.push).toHaveBeenCalledWith(page);
  });

  it('opens no editor from the name of a Kids profile', () => {
    app.user = KID;
    showProfile();

    fireEvent.click(screen.getByText('Léo'));

    expect(app.push).not.toHaveBeenCalled();
  });

  it('switches profile and signs out where it says so', () => {
    showProfile();

    fireEvent.click(screen.getByText('nav.changeProfile'));
    fireEvent.click(screen.getByText('auth.logout'));

    expect(app.switchProfile).toHaveBeenCalledTimes(1);
    expect(app.signOut).toHaveBeenCalledTimes(1);
  });

  it('says how much the downloads take once there is one', () => {
    app.downloads = { entries: ['i1'], totalBytes: 2 * 2 ** 30 };

    showProfile();

    expect(screen.getByText('2.0 GB')).toBeTruthy();
  });
});
