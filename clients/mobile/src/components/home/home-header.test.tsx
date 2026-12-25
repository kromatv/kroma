// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NavBesideContext } from '#mobile/lib/layout';

const app = vi.hoisted(() => ({ push: vi.fn(), kids: false, reachable: true }));

vi.mock('expo-router', () => ({ useRouter: () => ({ push: app.push }) }));
vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).reanimatedStub,
);
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('#mobile/components/cast/cast-icon-button.component', () => ({
  CastIconButton: () => null,
}));
vi.mock('#mobile/components/notification-bell.component', () => ({
  NotificationBell: () => null,
}));
vi.mock('#mobile/lib/downloads', () => ({
  useDownloads: () => ({ downloading: [], queuedItems: [] }),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/offline/offline', () => ({ useServerReachable: () => app.reachable }));
vi.mock('#mobile/lib/session', () => ({
  useSession: () => ({ user: { id: 'u1', kids: app.kids } }),
}));

const { scrolled } = await import('#mobile/lib/reanimated.fixture');
const { HomeHeader } = await import('./home-header.component');

const header = () => <HomeHeader fade={scrolled(0)} />;

afterEach(() => {
  cleanup();
  app.push.mockClear();
  app.kids = false;
  app.reachable = true;
});

describe('<HomeHeader>', () => {
  it('leads the page with the brand on a phone', () => {
    render(header());

    expect(screen.getByRole('img', { name: 'KROMA' })).toBeTruthy();
  });

  it('leads a Kids profile with the Kids brand', () => {
    app.kids = true;

    render(header());

    expect(screen.getByRole('img', { name: 'KROMA Kids' })).toBeTruthy();
  });

  it('leaves the brand to the sidebar beside the page', () => {
    render(<NavBesideContext value={81}>{header()}</NavBesideContext>);

    expect(screen.queryByRole('img', { name: /KROMA/ })).toBeNull();
  });

  it('opens the downloads', () => {
    render(header());

    fireEvent.click(screen.getByRole('button', { name: 'offline.downloads' }));

    expect(app.push).toHaveBeenCalledWith('/downloads');
  });

  it('says the server is out of reach beside the downloads', () => {
    app.reachable = false;

    render(header());

    expect(screen.getByText('connection.offline')).toBeTruthy();
  });

  it('says nothing about the server while it answers', () => {
    render(header());

    expect(screen.queryByText('connection.offline')).toBeNull();
  });
});
