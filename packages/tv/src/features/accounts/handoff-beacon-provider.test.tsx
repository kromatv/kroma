// @vitest-environment jsdom
import type { KromaClient } from '@kromatv/client';
import { AuthResult } from '@kromatv/client/accounts';
import { fakeClient } from '@kromatv/client/test';
import type { HandoffLoopOptions } from '@kromatv/core';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HandoffBeaconProvider } from '#tv/features/accounts/handoff-beacon-provider.component';
import { useHandoffBeacon } from '#tv/shared/providers/handoff-beacon';

const NAS = 'http://nas';
const NOBODY = { user: null, ready: true };
const ANA = { user: { id: 'ana' }, ready: true };

const ACCOUNT = AuthResult.parse({
  token: 'refresh',
  accessToken: 'access',
  user: {
    id: 'ana',
    email: 'ana@kroma.test',
    username: 'ana',
    permissions: [],
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  },
});

const login = vi.hoisted(() => vi.fn());
const session = vi.hoisted((): { user: object | null; ready: boolean; server: string | null } => ({
  user: null,
  ready: true,
  server: null,
}));
const loop = vi.hoisted(() => ({
  start: vi.fn<(options: HandoffLoopOptions) => void>(),
  rename: vi.fn(),
  stop: vi.fn(),
}));

vi.mock('@kromatv/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/core')>()),
  startHandoff: (options: HandoffLoopOptions) => {
    loop.start(options);
    return { rename: loop.rename, stop: loop.stop };
  },
}));
vi.mock('#tv/shared/providers/auth', () => ({ useAuth: () => ({ ...session, login }) }));
vi.mock('#tv/shared/providers/connection', () => ({
  useConnection: () => ({ activeServerUrl: session.server }),
}));
vi.mock('#tv/shared/providers/env', () => ({ useEnv: () => ({ platform: 'tizen' }) }));

const client = fakeClient();

function Printed() {
  const beacon = useHandoffBeacon();
  return <div>{beacon ? `waiting as ${beacon.check}` : 'not waiting'}</div>;
}

const television = ({
  name = 'Salon',
  at = client,
}: {
  name?: string;
  at?: KromaClient | null;
}) => (
  <HandoffBeaconProvider client={at} name={name}>
    <Printed />
  </HandoffBeaconProvider>
);

const started = (): HandoffLoopOptions => {
  const [options] = loop.start.mock.lastCall ?? [];
  if (!options) {
    throw new Error('expected the television to wait for an account');
  }
  return options;
};

const beaconUp = () => act(() => started().onBeacon({ name: 'Salon', check: 'K7QM' }));

beforeEach(() => {
  Object.assign(session, NOBODY, { server: NAS });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('a television waiting for an account', () => {
  it('goes up under its name and prints what a phone lists it under', () => {
    render(television({}));

    beaconUp();

    expect(started()).toMatchObject({ client, name: 'Salon', platform: 'tizen' });
    expect(screen.getByText('waiting as K7QM')).toBeTruthy();
  });

  it('signs in at the server it waited at', () => {
    render(television({}));

    started().onAuthenticated(ACCOUNT);

    expect(login).toHaveBeenCalledExactlyOnceWith(ACCOUNT, NAS);
  });

  it('takes a new name without starting over', () => {
    const { rerender } = render(television({}));

    rerender(television({ name: 'Chambre' }));

    expect(loop.rename).toHaveBeenLastCalledWith('Chambre');
    expect(loop.start).toHaveBeenCalledOnce();
    expect(loop.stop).not.toHaveBeenCalled();
  });

  it('stops, and prints nothing more, once someone is signed in', () => {
    const { rerender } = render(television({}));
    beaconUp();

    Object.assign(session, ANA);
    rerender(television({}));

    expect(loop.stop).toHaveBeenCalledOnce();
    expect(screen.getByText('not waiting')).toBeTruthy();
  });

  it('starts again at the next server it is turned to', () => {
    const { rerender } = render(television({}));

    session.server = 'http://attic';
    rerender(television({}));

    expect(loop.stop).toHaveBeenCalledOnce();
    expect(loop.start).toHaveBeenCalledTimes(2);
  });
});

describe('a television that waits for nobody', () => {
  it.each([
    ['while it is still reading its session', { ready: false }],
    ['before it has a server', { server: null }],
    ['with someone signed in', ANA],
  ])('puts up no beacon %s', (_, state) => {
    Object.assign(session, state);

    render(television({}));

    expect(loop.start).not.toHaveBeenCalled();
  });

  it('puts up no beacon without a client', () => {
    render(television({ at: null }));

    expect(loop.start).not.toHaveBeenCalled();
  });
});
