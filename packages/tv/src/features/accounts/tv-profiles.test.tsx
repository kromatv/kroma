// @vitest-environment jsdom

import type { KromaClient } from '@kromatv/client';
import { type StoredSession, UserId } from '@kromatv/client/accounts';
import { fakeClient } from '@kromatv/client/test';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Connection } from '#tv/shared/providers/connection';
import { pairedSession } from '#tv/shared/providers/server-owner.fixture';
import {
  answering,
  hasFocus,
  holdOk,
  NAS,
  openStage,
  press,
  remembered,
  remote,
  settle,
} from './account-stage.fixture';
import { TvProfiles } from './tv-profiles.component';

const kids = { list: vi.fn(), open: vi.fn() };
const logout = vi.fn();

vi.mock('#tv/shared/device/api-client', () => ({
  makeClient: (): KromaClient => fakeClient({ accounts: { kids, logout } }),
}));

const LEO = { id: UserId.parse('u-Leo'), username: 'Leo' };

const open = (accounts: readonly StoredSession[], connection: Partial<Connection> = {}) =>
  openStage({ screens: { profiles: TvProfiles }, accounts, connection });

beforeEach(() => {
  vi.useFakeTimers();
  answering({ [NAS]: {} });
  kids.list.mockResolvedValue([]);
  logout.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe('the profiles remembered on this television', () => {
  it('opens on the first one', async () => {
    await open([remembered('Ana'), remembered('Max')]);

    expect(hasFocus('Ana')).toBe(true);
  });

  it('names the server of each: as it was saved, or by its host', async () => {
    answering({ [NAS]: {}, 'http://attic:4040': {} });

    await open([remembered('Ana'), remembered('Max', {}, 'http://attic:4040')], {
      servers: [{ url: NAS, name: 'Salon', lastUsedAt: 1 }],
    });

    expect(screen.getByText('Salon')).toBeTruthy();
    expect(screen.getByText('attic')).toBeTruthy();
  });

  it('names the active server for a profile remembered without one', async () => {
    await open([{ ...remembered('Ana'), serverUrl: undefined }], { activeServerName: 'Salon' });

    expect(screen.getByText('Salon')).toBeTruthy();
  });

  it('says KROMA when no server has a name', async () => {
    await open([{ ...remembered('Ana'), serverUrl: undefined }]);

    expect(screen.getByText('KROMA')).toBeTruthy();
  });

  it('signs in to a profile with no PIN', async () => {
    const { setActiveServer } = await open([remembered('Ana')]);

    await press('Ana');

    expect(setActiveServer).toHaveBeenCalledWith(NAS);
  });

  it('asks the PIN of a profile that has one', async () => {
    await open([remembered('Ana', { hasPin: true })]);

    await press('Ana');

    expect(screen.getByText('screen:pin')).toBeTruthy();
  });

  it('says a server is offline and does not sign in to its profiles', async () => {
    answering({});
    const { setActiveServer } = await open([remembered('Ana')]);

    await press('Ana');

    expect(screen.getByText('Offline')).toBeTruthy();
    expect(setActiveServer).not.toHaveBeenCalled();
  });
});

describe('the Kids profiles a member here can open', () => {
  it('offers one that is not remembered, and signs in to it', async () => {
    kids.list.mockResolvedValue([LEO]);
    kids.open.mockResolvedValue({ ...pairedSession(), accessToken: 'leo-access' });
    const { setActiveServer } = await open([remembered('Ana')]);

    await press('Leo');

    expect(kids.open).toHaveBeenCalledExactlyOnceWith('Ana-access', LEO.id);
    expect(setActiveServer).toHaveBeenCalledWith(NAS);
  });

  it('does not open one while its server is offline', async () => {
    answering({});
    kids.list.mockResolvedValue([LEO]);
    await open([remembered('Ana')]);

    await press('Leo');

    expect(kids.open).not.toHaveBeenCalled();
  });

  it('shows a remembered one once', async () => {
    kids.list.mockResolvedValue([LEO]);

    await open([remembered('Ana'), remembered('Leo')]);

    expect(screen.getAllByRole('button', { name: 'Leo' })).toHaveLength(1);
  });
});

describe('adding a profile', () => {
  it('opens on the Add tile when nothing is remembered', async () => {
    await open([]);

    expect(hasFocus('Add profile')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Add a Kids profile' })).toBeNull();
  });

  it('starts with the choice of a server', async () => {
    await open([]);

    await press('Add profile');

    expect(screen.getByText('screen:addProfile')).toBeTruthy();
  });

  it('offers a Kids profile where someone who manages users is remembered', async () => {
    await open([remembered('Ana', { permissions: ['users.manage'] })]);

    await press('Add a Kids profile');

    expect(screen.getByText('screen:addKids')).toBeTruthy();
  });
});

describe('the settings of the television', () => {
  it('open with nobody signed in', async () => {
    await open([]);

    await press('Settings');

    expect(screen.getByText('screen:deviceSettings')).toBeTruthy();
  });
});

describe('a profile held with OK', () => {
  it('is signed out of this television and of its server', async () => {
    await open([remembered('Ana'), remembered('Max')]);
    await holdOk();

    await press('Sign out');

    expect(logout).toHaveBeenCalledExactlyOnceWith('Ana-access');
    expect(screen.queryByRole('button', { name: 'Ana' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Max' })).toBeTruthy();
  });

  it('is forgotten here when its server cannot be told', async () => {
    logout.mockRejectedValue(new TypeError('Failed to fetch'));
    await open([remembered('Ana')]);
    await holdOk();

    await press('Sign out');

    expect(screen.queryByRole('button', { name: 'Ana' })).toBeNull();
  });

  it('is only forgotten here when it has no server', async () => {
    await open([{ ...remembered('Ana'), serverUrl: undefined }]);
    await holdOk();

    await press('Sign out');

    expect(logout).not.toHaveBeenCalled();
  });

  it('is kept when Back closes the sheet', async () => {
    await open([remembered('Ana')]);
    await holdOk();

    await remote('Escape');
    await settle(1000);

    expect(screen.queryByText('Sign out')).toBeNull();
    expect(screen.getByRole('button', { name: 'Ana' })).toBeTruthy();
  });
});
