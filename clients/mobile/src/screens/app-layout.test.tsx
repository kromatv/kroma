// @vitest-environment jsdom

import { act, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface ScreenProps {
  name: string;
  listeners: { transitionEnd(event: { data: { closing: boolean } }): void };
}

const phone = vi.hoisted(() => {
  const session: { status: string; serverUrl: string | null } = {
    status: 'signedIn',
    serverUrl: 'https://kroma.test',
  };
  const players: ScreenProps[] = [];
  return { session, players, keptReadsReady: true, lockUpright: vi.fn() };
});

vi.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => <p>{`sent to ${href}`}</p>,
  Stack: Object.assign(({ children }: { children: ReactNode }) => children, {
    Screen: (props: ScreenProps) => {
      phone.players.push(props);
      return <p>{props.name}</p>;
    },
  }),
}));
vi.mock('#mobile/components/cast/remote-room.component', () => ({
  SteeredRoom: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('#mobile/components/compat-gate.component', () => ({
  CompatGate: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('#mobile/lib/modules/app-module-host.component', () => ({
  AppModuleHost: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('#mobile/lib/intents/system-intents.component', () => ({ SystemIntents: () => null }));
vi.mock('#mobile/lib/widgets', () => ({ WidgetsPublisher: () => null }));
vi.mock('#mobile/lib/offline/offline', () => ({ useKeptReadsReady: () => phone.keptReadsReady }));
vi.mock('#mobile/lib/orientation', () => ({
  lockUpright: phone.lockUpright,
  useUprightOrientation: () => 'portrait_up',
}));
vi.mock('#mobile/lib/session', () => ({ useSession: () => phone.session }));
vi.mock('#mobile/lib/use-kids-routes.hook', () => ({ useKidsRoutes: () => undefined }));

const { default: AppLayout } = await import('../app/(app)/_layout');

beforeEach(() => {
  phone.session = { status: 'signedIn', serverUrl: 'https://kroma.test' };
  phone.players.length = 0;
  phone.lockUpright.mockClear();
});

describe('the app behind its sign-in', () => {
  it('opens for a signed-in profile', () => {
    render(<AppLayout />);

    expect(screen.getByText('player/[id]')).toBeTruthy();
    expect(screen.getByText('trailer/[kind]/[tmdbId]')).toBeTruthy();
  });

  it('draws nothing while the session is still read', () => {
    phone.session.status = 'booting';

    const { container } = render(<AppLayout />);

    expect(container.childElementCount).toBe(0);
  });

  it.each([
    ['https://kroma.test', '/sign-in'],
    [null, '/connect'],
  ])('leads a signed-out phone whose server is %s to %s', (serverUrl, page) => {
    phone.session = { status: 'signedOut', serverUrl };

    render(<AppLayout />);

    expect(screen.getByText(`sent to ${page}`)).toBeTruthy();
  });

  it('turns the phone upright again once a player has closed, not as it opens', () => {
    render(<AppLayout />);
    const [player] = phone.players;

    act(() => player?.listeners.transitionEnd({ data: { closing: false } }));
    const asOpened = phone.lockUpright.mock.calls.length;
    act(() => player?.listeners.transitionEnd({ data: { closing: true } }));

    expect(asOpened).toBe(0);
    expect(phone.lockUpright).toHaveBeenCalledTimes(1);
  });
});
