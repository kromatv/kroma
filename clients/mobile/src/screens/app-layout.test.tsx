import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MOBILE } from '#mobile/lib/theme';

interface ScreenProps {
  name: string;
  options?: unknown;
  listeners?: { transitionEnd(event: { data: { closing: boolean } }): void };
}

const phone = vi.hoisted(() => {
  const session: { status: string; serverUrl: string | null } = {
    status: 'signedIn',
    serverUrl: 'https://kroma.test',
  };
  const screens: ScreenProps[] = [];
  return { session, screens, keptReadsReady: true, lockUpright: vi.fn() };
});

vi.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => <p>{`sent to ${href}`}</p>,
  Stack: Object.assign(({ children }: { children: ReactNode }) => children, {
    Screen: (props: ScreenProps) => {
      phone.screens.push(props);
      return <p>{props.name}</p>;
    },
  }),
}));
vi.mock('#mobile/components/cast/remote-room.component', () => ({
  SteeredRoom: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('#mobile/components/cast/remote-activity.component', () => ({
  RemoteActivity: () => null,
}));
vi.mock('#mobile/components/compat-gate.component', () => ({
  CompatGate: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('#mobile/components/under-bar-layout', () => ({
  underBar: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('#mobile/lib/modules/app-module-host.component', () => ({
  AppModuleHost: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('#mobile/lib/icon-shortcuts/icon-shortcuts.component', () => ({
  IconShortcuts: () => null,
}));
vi.mock('#mobile/components/downloads/downloads-activity.component', () => ({
  DownloadsActivity: () => null,
}));
vi.mock('#mobile/components/offline-notice.component', () => ({ OfflineNotice: () => null }));
vi.mock('#mobile/lib/links/follow-films.component', () => ({ FollowFilms: () => null }));
vi.mock('#mobile/lib/links/follow-links.component', () => ({ FollowLinks: () => null }));
vi.mock('#mobile/lib/intents/system-intents.component', () => ({ SystemIntents: () => null }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/top-bar.hook', () => ({ useTopBar: () => () => ({}) }));
vi.mock('#mobile/lib/widgets', () => ({ WidgetsPublisher: () => null }));
vi.mock('#mobile/lib/offline/offline', () => ({ useKeptReadsReady: () => phone.keptReadsReady }));
vi.mock('#mobile/lib/orientation', () => ({
  lockUpright: phone.lockUpright,
  useUprightOrientation: () => 'portrait_up',
}));
vi.mock('#mobile/lib/session', () => ({ useSession: () => phone.session }));
vi.mock('#mobile/lib/use-kids-routes.hook', () => ({ useKidsRoutes: () => undefined }));

const { default: AppLayout, ErrorBoundary } = await import('../app/(app)/_layout');

function hidesItsBar(options: unknown): boolean {
  const drawn: unknown = typeof options === 'function' ? options({ route: {} }) : options;
  return (
    typeof drawn === 'object' &&
    drawn !== null &&
    'headerShown' in drawn &&
    drawn.headerShown === false
  );
}

beforeEach(() => {
  phone.session = { status: 'signedIn', serverUrl: 'https://kroma.test' };
  phone.screens.length = 0;
});

describe('the app behind its sign-in', () => {
  it('opens for a signed-in profile', () => {
    render(<AppLayout />);

    expect(screen.getByText('player/[id]')).toBeTruthy();
    expect(screen.getByText('trailer/[kind]/[tmdbId]')).toBeTruthy();
  });

  it('says what went wrong with a part of it that is no page, and draws it again when asked to', () => {
    const retry = vi.fn(() => Promise.resolve());
    render(<ErrorBoundary error={new Error('x is undefined')} retry={retry} />);

    fireEvent.click(screen.getByText('error.retry'));

    expect(screen.getByText('x is undefined')).toBeTruthy();
    expect(retry).toHaveBeenCalledOnce();
  });

  it('draws nothing while the session is still read', () => {
    phone.session.status = 'booting';

    const { container } = render(<AppLayout />);

    expect(container.childElementCount).toBe(0);
  });

  it.each([
    ['https://kroma.test', '/sign-in'],
    [null, '/sign-in?phase=server'],
  ])('leads a signed-out phone whose server is %s to %s', (serverUrl, page) => {
    phone.session = { status: 'signedOut', serverUrl };

    render(<AppLayout />);

    expect(screen.getByText(`sent to ${page}`)).toBeTruthy();
  });

  it('draws the bar and its way back over every page but the ones that draw their own', () => {
    render(<AppLayout />);

    const barless = phone.screens.filter(({ options }) => hidesItsBar(options));

    expect(barless.map(({ name }) => name)).toEqual([
      '(tabs)',
      'welcome',
      'admin',
      'cast',
      'player/[id]',
      'trailer/[kind]/[tmdbId]',
    ]);
  });

  it.each(['player/[id]', 'trailer/[kind]/[tmdbId]'])('opens %s on a dark page', (name) => {
    render(<AppLayout />);

    const player = phone.screens.find((drawn) => drawn.name === name);

    expect(player?.options).toMatchObject({ contentStyle: { backgroundColor: MOBILE.colors.bg } });
  });

  it('names the tabs after the one shown, for whoever goes back to them', () => {
    render(<AppLayout />);
    const tabs = phone.screens.find(({ name }) => name === '(tabs)');
    const state = { index: 1, routes: [{ name: 'index' }, { name: 'films' }] };

    const options = typeof tabs?.options === 'function' ? tabs.options({ route: { state } }) : null;

    expect(options).toMatchObject({ title: 'nav.films' });
  });

  it('turns the phone upright again once a player has closed, not as it opens', () => {
    render(<AppLayout />);
    const player = phone.screens.find(({ name }) => name === 'player/[id]');

    act(() => player?.listeners?.transitionEnd({ data: { closing: false } }));
    const asOpened = phone.lockUpright.mock.calls.length;
    act(() => player?.listeners?.transitionEnd({ data: { closing: true } }));

    expect(asOpened).toBe(0);
    expect(phone.lockUpright).toHaveBeenCalledTimes(1);
  });
});
