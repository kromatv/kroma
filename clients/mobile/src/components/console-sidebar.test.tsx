// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const app = vi.hoisted(() => ({
  canGoBack: true,
  goBack: vi.fn(),
  replace: vi.fn(),
  push: vi.fn(),
  dismissTo: vi.fn(),
}));

vi.mock('expo-router', () => ({
  useNavigation: () => ({ canGoBack: () => app.canGoBack, goBack: app.goBack }),
  usePathname: () => '/admin',
  usePreventRemove: () => undefined,
  useRouter: () => ({ replace: app.replace, push: app.push, dismissTo: app.dismissTo }),
}));
vi.mock('expo-web-browser', () => ({ openBrowserAsync: vi.fn() }));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/modules/app-module-panels.component', () => ({ AppModulePanels: () => null }));
vi.mock('@kromatv/admin', async (importOriginal) => {
  const admin = await importOriginal<typeof import('@kromatv/admin')>();
  function ConsoleMenu() {
    const { open } = admin.useAdminPlatform();
    return (
      <button type="button" onClick={() => open({ to: '/admin/users' })}>
        users
      </button>
    );
  }
  return { ...admin, ConsoleMenu, useAdmin: () => ({ serverInfo: { name: 'Home' } }) };
});

const { AdminPlatformContext } = await import('@kromatv/admin');
const { useMobileAdminPlatform } = await import('#mobile/lib/admin-platform.hook');
const { ConsoleSidebar } = await import('./console-sidebar.component');

const SERVER = 'https://media.example';

function Console() {
  const platform = useMobileAdminPlatform(SERVER);
  return (
    <AdminPlatformContext value={platform}>
      <ConsoleSidebar serverUrl={SERVER} />
    </AdminPlatformContext>
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  app.canGoBack = true;
});

describe('ConsoleSidebar', () => {
  it('goes back to the page the console was opened from, under its server', () => {
    render(<Console />);

    fireEvent.click(screen.getByText('nav.account'));

    expect(screen.getByText('Home')).toBeTruthy();
    expect(app.goBack).toHaveBeenCalledOnce();
    expect(app.replace).not.toHaveBeenCalled();
  });

  it('goes to the account when nothing is behind it', () => {
    app.canGoBack = false;
    render(<Console />);

    fireEvent.click(screen.getByText('nav.account'));

    expect(app.replace).toHaveBeenCalledExactlyOnceWith('/profile');
    expect(app.goBack).not.toHaveBeenCalled();
  });

  it('puts the page pressed in the place of the one shown', () => {
    render(<Console />);

    fireEvent.click(screen.getByText('users'));

    expect(app.dismissTo).toHaveBeenCalledExactlyOnceWith('/admin');
    expect(app.push).toHaveBeenCalledExactlyOnceWith('/admin/users');
  });
});
