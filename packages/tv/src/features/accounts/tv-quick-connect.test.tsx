// @vitest-environment jsdom

import type { PairingStatus, QuickConnectInit } from '@kromatv/client/accounts';
import { fakeClient } from '@kromatv/client/test';
import { onScreen } from '@kromatv/ui/testing';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '#tv/shared/providers/auth';
import { ConnectionProvider } from '#tv/shared/providers/connection';
import { connectionWith } from '#tv/shared/providers/connection.fixture';
import { ServerOwnerProvider } from '#tv/shared/providers/server-owner';
import {
  type AskConfig,
  EMPTY_SERVER,
  OWNED_SERVER,
  pairedSession,
  unreachable,
} from '#tv/shared/providers/server-owner.fixture';
import { TvNavProvider } from '#tv/shared/navigation/router';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';
import { TvQuickConnect } from '#tv/features/accounts/tv-quick-connect.component';

const CODE = '4821';

const noop = () => undefined;

type Initiate = (previous?: string) => Promise<QuickConnectInit>;
type Poll = (secret: string) => Promise<PairingStatus>;

const pairing = (): Promise<QuickConnectInit> =>
  Promise.resolve({
    code: CODE,
    secret: crypto.randomUUID(),
    expiresInSec: 300,
    authorizeUrl: null,
  });

const codes = (...minted: Partial<QuickConnectInit>[]) => {
  const initiate = vi.fn<Initiate>();
  for (const init of minted) {
    initiate.mockResolvedValueOnce({
      code: CODE,
      secret: `secret-${init.code}`,
      expiresInSec: 300,
      authorizeUrl: null,
      ...init,
    });
  }
  return initiate;
};

const waiting: Poll = () => Promise.resolve({ status: 'pending' });

const owned: AskConfig = () => Promise.resolve(OWNED_SERVER);

const late: Initiate = () =>
  new Promise((resolve) => {
    setTimeout(() => resolve(pairing()), 1000);
  });

const POLL_MS = 2500;

const settle = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

interface Opening {
  poll?: Poll;
  serverName?: string | null;
  active?: boolean;
}

async function open(
  config: AskConfig,
  initiate: Initiate,
  { poll = waiting, serverName = 'Salon', active = true }: Opening = {},
) {
  const client = fakeClient({ accounts: { config, quickConnect: { initiate, poll } } });
  const connection = connectionWith({
    client,
    activeServerUrl: active ? client.baseUrl : null,
    activeServerName: serverName,
  });
  render(
    onScreen(
      <TvNavProvider screens={stubScreens()}>
        <ConnectionProvider value={connection}>
          <AuthProvider
            client={client}
            activeServerUrl={client.baseUrl}
            setActiveServer={noop}
            onSignedInChange={noop}
          >
            <ServerOwnerProvider client={client}>
              <TvQuickConnect />
            </ServerOwnerProvider>
          </AuthProvider>
        </ConnectionProvider>
      </TvNavProvider>,
    ),
  );
  await settle();
}

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
});

describe('TvQuickConnect', () => {
  it('shows a pairing code on a server that has an account', async () => {
    const initiate = vi.fn<Initiate>(pairing);

    await open(() => Promise.resolve(OWNED_SERVER), initiate);

    expect(screen.getByText(CODE)).toBeTruthy();
    expect(initiate).toHaveBeenCalledOnce();
  });

  it('asks for no pairing code while the server has no account', async () => {
    const initiate = vi.fn<Initiate>(pairing);

    await open(() => Promise.resolve(EMPTY_SERVER), initiate);

    expect(initiate).not.toHaveBeenCalled();
    expect(screen.queryByText(CODE)).toBeNull();
  });

  it('asks for no pairing code before the server has said whether it has an account', async () => {
    const initiate = vi.fn<Initiate>(pairing);

    await open(() => new Promise<typeof EMPTY_SERVER>(noop), initiate);

    expect(initiate).not.toHaveBeenCalled();
  });

  it('asks for no pairing code while no server is the active one', async () => {
    const initiate = vi.fn<Initiate>(pairing);

    await open(owned, initiate, { active: false });

    expect(initiate).not.toHaveBeenCalled();
  });

  it('says nothing of a failure while the first code is on its way', async () => {
    await open(owned, () => new Promise<QuickConnectInit>(noop));

    expect(screen.queryByText('Quick Connect unavailable')).toBeNull();
  });

  it('still tries a server that did not answer, and reports that failure itself', async () => {
    await open(unreachable, unreachable);

    expect(screen.getByText('Quick Connect unavailable')).toBeTruthy();
  });

  it('shows a code as soon as a server that gave none gives one', async () => {
    const initiate = vi.fn<Initiate>(unreachable);
    await open(owned, initiate);
    const refused = screen.queryByText('Quick Connect unavailable');
    initiate.mockImplementation(pairing);

    await settle(5000);

    expect(refused).toBeTruthy();
    expect(screen.getByText(CODE)).toBeTruthy();
  });
});

describe('a pairing code on the screen', () => {
  it('names the server and comes with a QR of the page that approves it', async () => {
    await open(owned, pairing);

    expect(screen.getByText('Salon')).toBeTruthy();
    expect(document.querySelector('svg path[fill="black"]')).toBeTruthy();
  });

  it('says KROMA for a server that has no name', async () => {
    await open(owned, pairing, { serverName: null });

    expect(screen.getByText('KROMA')).toBeTruthy();
  });

  it('pairs without a QR when the address is too long for one', async () => {
    await open(
      owned,
      codes({ code: CODE, authorizeUrl: `https://kroma.test/${'x'.repeat(3000)}` }),
    );

    expect(screen.getByText(CODE)).toBeTruthy();
    expect(document.querySelector('svg path[fill="black"]')).toBeNull();
  });

  it('signs the profile in once someone approves it', async () => {
    const poll = vi.fn(waiting);
    await open(owned, codes({ code: '1111' }), { poll });
    poll.mockResolvedValue({ status: 'authorized', ...pairedSession() });

    await settle(POLL_MS);

    expect(poll).toHaveBeenLastCalledWith('secret-1111');
    expect(localStorage.getItem('kroma.accounts')).toContain('Alex');
  });

  it('stops asking once it is approved', async () => {
    const poll = vi.fn<Poll>(() => Promise.resolve({ status: 'authorized', ...pairedSession() }));
    await open(owned, codes({ code: '1111' }), { poll });
    await settle(POLL_MS);

    await settle(600_000);

    expect(poll).toHaveBeenCalledOnce();
  });

  it('keeps asking after a poll that failed', async () => {
    const poll = vi.fn<Poll>(unreachable);
    await open(owned, codes({ code: '1111' }), { poll });

    await settle(POLL_MS * 3);

    expect(poll).toHaveBeenCalledTimes(3);
    expect(screen.getByText('1111')).toBeTruthy();
  });

  it('is replaced when the server no longer knows it', async () => {
    const initiate = codes({ code: '1111' }, { code: '2222' });
    await open(owned, initiate, { poll: () => Promise.resolve({ status: 'expired' }) });

    await settle(POLL_MS);

    expect(screen.getByText('2222')).toBeTruthy();
    expect(initiate).toHaveBeenLastCalledWith('secret-1111');
  });

  it('is replaced just before it lapses', async () => {
    await open(owned, codes({ code: '1111', expiresInSec: 60 }, { code: '2222' }));
    await settle(54_999);
    const before = screen.queryByText('1111');

    await settle(1);

    expect(before).toBeTruthy();
    expect(screen.getByText('2222')).toBeTruthy();
  });

  it('is no longer asked about once the screen is left', async () => {
    const poll = vi.fn(waiting);
    await open(owned, codes({ code: '1111' }), { poll });

    cleanup();
    await settle(600_000);

    expect(poll).not.toHaveBeenCalled();
  });

  it('is not shown when it arrives after the screen was left', async () => {
    const poll = vi.fn(waiting);
    await open(owned, late, { poll });

    cleanup();
    await settle(600_000);

    expect(poll).not.toHaveBeenCalled();
  });
});
