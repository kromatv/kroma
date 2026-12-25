// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const hold = vi.hoisted(() => ({ ready: true, authed: true, width: 257 }));
const app = vi.hoisted(() => ({ client: {}, listen: vi.fn() }));

vi.mock('@kromatv/app', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/app')>()),
  useInboxStream: app.listen,
}));
vi.mock('@kromatv/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui')>()),
  CastProvider: ({ children }: { children: ReactNode }) => <div data-testid="cast">{children}</div>,
}));
vi.mock('@kromatv/ui/kit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui/kit')>()),
  useSidebar: () => ({ width: hold.width }),
}));
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Outlet: () => <div>page</div>,
}));
vi.mock('#web/app/sidebar.component', () => ({
  AppSidebar: ({ children }: { children: ReactNode }) => (
    <div data-testid="sidebar">{children}</div>
  ),
  MobileTopbar: () => <div>topbar</div>,
}));
vi.mock('#web/features/catalog/modal-hosts.component', () => ({ CatalogModalHosts: () => null }));
vi.mock('#web/features/notifications/notification-presses.component', () => ({
  NotificationPresses: () => null,
}));
vi.mock('#web/features/notifications/seal-push.component', () => ({ SealPush: () => null }));
vi.mock('#web/features/playback/ahead/pointed-ahead.component', () => ({
  PointedAhead: () => null,
}));
vi.mock('#web/features/playback/cast/cast-bar.component', () => ({
  CastBar: ({ inset }: { inset: number }) => <div data-testid="bar" data-inset={inset} />,
}));
vi.mock('#web/features/setup/resume-setup.component', () => ({ ResumeSetup: () => null }));
vi.mock('#web/shared/lib/navigation/require-auth.hook', () => ({
  useRequireAuth: () => ({ ready: hold.ready, authed: hold.authed }),
}));
vi.mock('#web/shared/lib/navigation/use-kids-routes.hook', () => ({
  useKidsRoutes: () => undefined,
}));
vi.mock('#web/shared/lib/providers/web-runtime', () => ({ useWebRuntime: () => app }));
vi.mock('#web/shared/lib/providers/auth-context', () => ({ useViewerId: () => 'ana' }));
vi.mock('#web/shared/ui/cast/cast-picker.component', () => ({ CastPicker: () => null }));
vi.mock('#web/shared/ui/connection/direct-offer.component', () => ({ DirectOffer: () => null }));

import { Route } from './_app';

function layout() {
  const Layout = Route.options.component;
  if (!Layout) {
    throw new Error('the app route has a layout');
  }
  return render(<Layout />);
}

beforeEach(() => {
  hold.ready = true;
  hold.authed = true;
  hold.width = 257;
});
afterEach(cleanup);

describe('the app layout', () => {
  it('renders nothing before the session is ready', () => {
    hold.ready = false;

    const { container } = layout();

    expect(container.innerHTML).toBe('');
  });

  it('renders nothing for a signed-out visitor', () => {
    hold.authed = false;

    const { container } = layout();

    expect(container.innerHTML).toBe('');
  });

  it('lays the page, its top bar and the cast bar out beside the sidebar', () => {
    layout();

    const room = screen.getByTestId('sidebar');
    expect(room.textContent).toContain('topbar');
    expect(room.textContent).toContain('page');
    expect(room.contains(screen.getByTestId('bar'))).toBe(true);
  });

  it('listens to the server for the person signed in', () => {
    layout();

    expect(app.listen).toHaveBeenCalledWith(app.client, 'ana');
  });

  it('keeps the cast bar clear of the column standing beside the page', () => {
    layout();

    expect(screen.getByTestId('bar').getAttribute('data-inset')).toBe('257');
  });

  it('lays the cast bar across the whole width where no column stands', () => {
    hold.width = 0;

    layout();

    expect(screen.getByTestId('bar').getAttribute('data-inset')).toBe('0');
  });
});
