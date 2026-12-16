// @vitest-environment jsdom

import type { AdminPlatform, CurrentLink } from '@kromatv/admin';
import { cleanup, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest';
import { useMobileAdminPlatform, useSidebarAdminPlatform } from './admin-platform.hook';
import { type ConsoleLayout, ConsoleLayoutContext } from './console-layout';

interface Mocks {
  pathname: string;
  push: Mock;
  dismissTo: Mock;
  browse: Mock;
}

const mocks: Mocks = vi.hoisted(() => ({
  pathname: '/admin',
  push: vi.fn(),
  dismissTo: vi.fn(),
  browse: vi.fn(),
}));

vi.mock('expo-router', () => ({
  usePathname: () => mocks.pathname,
  usePreventRemove: () => undefined,
  useRouter: () => ({ push: mocks.push, dismissTo: mocks.dismissTo }),
}));
vi.mock('expo-web-browser', () => ({ openBrowserAsync: mocks.browse }));
vi.mock('#mobile/lib/modules/app-module-panels.component', () => ({ AppModulePanels: () => null }));

const SERVER = 'https://media.example';

afterEach(() => {
  vi.clearAllMocks();
  mocks.pathname = '/admin';
});

function laidOut(layout: ConsoleLayout) {
  return ({ children }: Readonly<{ children: ReactNode }>) => (
    <ConsoleLayoutContext value={layout}>{children}</ConsoleLayoutContext>
  );
}

function Probe({ link }: Readonly<{ link: CurrentLink }>) {
  const { Current } = useMobileAdminPlatform(SERVER);
  return (
    <Current link={link}>{(shown) => <output>{shown ? 'current' : 'elsewhere'}</output>}</Current>
  );
}

function current(link: CurrentLink, layout: ConsoleLayout = 'stack'): boolean {
  render(<Probe link={link} />, { wrapper: laidOut(layout) });
  const said = screen.getByRole('status').textContent;
  cleanup();
  return said === 'current';
}

function sidebar(): AdminPlatform {
  const { result } = renderHook(() =>
    useSidebarAdminPlatform(useMobileAdminPlatform(SERVER), SERVER),
  );
  return result.current;
}

describe('the page the app marks as shown', () => {
  it('is the screen the app is on', () => {
    mocks.pathname = '/admin/users';

    expect(current({ to: '/admin/users' })).toBe(true);
    expect(current({ to: '/admin/history' })).toBe(false);
  });

  it('takes in a screen under it', () => {
    mocks.pathname = '/admin/modules/tv.kroma.vpn';

    expect(current({ to: '/admin/modules' })).toBe(true);
  });

  it("is a module's page while its screen is shown", () => {
    mocks.pathname = '/admin/m/downloads';

    expect(current({ to: '/admin/$', params: { _splat: 'downloads' } })).toBe(true);
  });

  it("is the dashboard on the console's index beside the menu", () => {
    expect(current({ to: '/admin', exact: true }, 'split')).toBe(true);
  });

  it("is nothing on the console's index on a phone, which is the menu", () => {
    expect(current({ to: '/admin', exact: true }, 'stack')).toBe(false);
  });

  it('is never a page the app leaves to the web', () => {
    mocks.pathname = '/admin/store';

    expect(current({ to: '/admin/store' })).toBe(false);
  });
});

describe('a page opened from the sidebar', () => {
  it("takes the place of the page shown, over the console's index", () => {
    sidebar().open({ to: '/admin/users' });

    expect(mocks.dismissTo).toHaveBeenCalledWith('/admin');
    expect(mocks.push).toHaveBeenCalledWith('/admin/users');
    expect(mocks.dismissTo.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.push.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("goes to the server's web page without leaving the page shown", () => {
    sidebar().open({ to: '/admin/store' });

    expect(mocks.dismissTo).not.toHaveBeenCalled();
    expect(mocks.browse).toHaveBeenCalledWith(`${SERVER}/admin/store`);
  });

  it('keeps every other service the console has', () => {
    sidebar().openPage('https://kroma.tv');

    expect(mocks.browse).toHaveBeenCalledWith('https://kroma.tv');
  });
});

describe('the way back of a page under another', () => {
  it("is the screen's bar, so the page draws none of its own", () => {
    const { result } = renderHook(() => useMobileAdminPlatform(SERVER));

    expect(result.current.drawsBack).toBe(true);
  });
});
