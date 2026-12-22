// @vitest-environment jsdom

import { KromaApiError } from '@kromatv/client';
import type { StoredSession } from '@kromatv/client/accounts';
import { fakeClient } from '@kromatv/client/test';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pairedSession } from '#tv/shared/providers/server-owner.fixture';
import {
  answering,
  hasFocus,
  NAS,
  openStage,
  remembered,
  remote,
  type,
} from './account-stage.fixture';
import { TvPin } from './tv-pin.component';

const exchangeToken = vi.fn();
const verifyPin = vi.fn();
const setAuthToken = vi.fn();

vi.mock('#tv/shared/device/api-client', () => ({
  makeClient: () =>
    Object.assign(fakeClient({ accounts: { exchangeToken, verifyPin } }), { setAuthToken }),
}));

const ANA = remembered('Ana', { hasPin: true });

const open = (account: StoredSession = ANA, next?: 'addKids') =>
  openStage({
    screens: { pin: TvPin },
    enter: (nav) => nav.go('pin', { account, next }),
    accounts: [account],
  });

beforeEach(() => {
  vi.useFakeTimers();
  answering({});
  exchangeToken.mockResolvedValue({ ...pairedSession(), token: 'ana-token' });
  verifyPin.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe('unlocking a profile behind its PIN', () => {
  it('names the profile and opens on the keypad', async () => {
    await open();

    expect(screen.getByText('Ana')).toBeTruthy();
    expect(hasFocus('1')).toBe(true);
  });

  it('signs in on the fourth digit and lands on the home screen', async () => {
    const { setActiveServer } = await open();

    await type('1234');

    expect(exchangeToken).toHaveBeenCalledExactlyOnceWith('Ana-access', '1234');
    expect(setAuthToken).toHaveBeenCalledExactlyOnceWith('ana-token');
    expect(verifyPin).toHaveBeenCalledExactlyOnceWith('1234');
    expect(setActiveServer).toHaveBeenCalledExactlyOnceWith(NAS);
    expect(screen.getByText('screen:home')).toBeTruthy();
  });

  it('goes on to the screen the PIN was asked for', async () => {
    await open(ANA, 'addKids');

    await type('1234');

    expect(screen.getByText('screen:addKids')).toBeTruthy();
  });

  it('says a wrong PIN is wrong and stays', async () => {
    exchangeToken.mockRejectedValue(new KromaApiError(401, 'no', { pinRequired: true }));
    const { setActiveServer } = await open();

    await type('1234');

    expect(screen.getByText('Incorrect PIN')).toBeTruthy();
    expect(setActiveServer).not.toHaveBeenCalled();
  });

  it('forgets a profile revoked from elsewhere and starts pairing it again', async () => {
    exchangeToken.mockRejectedValue(new KromaApiError(401, 'gone', { tokenInvalid: true }));
    await open();

    await type('1234');

    expect(screen.getByText('screen:addProfile')).toBeTruthy();
    expect(localStorage.getItem('kroma.accounts')).toBe('[]');
    expect(verifyPin).not.toHaveBeenCalled();
  });

  it('asks nobody for a profile remembered without a server', async () => {
    await open({ ...ANA, serverUrl: undefined });

    await type('1234');

    expect(exchangeToken).not.toHaveBeenCalled();
    expect(screen.getByText('PIN-protected profile')).toBeTruthy();
  });

  it('returns to the picker on Back', async () => {
    await open();

    await remote('Escape');

    expect(screen.getByText('screen:profiles')).toBeTruthy();
  });
});
