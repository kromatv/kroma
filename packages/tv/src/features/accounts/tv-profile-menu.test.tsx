// @vitest-environment jsdom

import type { StoredSession } from '@kromatv/client/accounts';
import { fakeClient } from '@kromatv/client/test';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Connection } from '#tv/shared/providers/connection';
import { answering, hasFocus, NAS, openStage, press, remembered } from './account-stage.fixture';
import { TvProfileMenu } from './tv-profile-menu.component';

const ANA = remembered('Ana');

const logout = vi.fn();

const client = fakeClient({
  accounts: {
    exchangeToken: () => new Promise(() => undefined),
    logout,
    relock: () => Promise.resolve(undefined),
  },
  media: { artwork: { resolve: () => null } },
});

const open = (connection: Partial<Connection>, signedIn: StoredSession | null = ANA) =>
  openStage({
    screens: { profileMenu: TvProfileMenu },
    enter: (nav) => nav.go('profileMenu'),
    client,
    signedIn,
    connection,
  });

beforeEach(() => {
  vi.useFakeTimers();
  answering({});
  logout.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe('the settings of a signed-in profile', () => {
  it('names the profile and opens on its first group', async () => {
    await open({ activeServerUrl: NAS });

    expect(screen.getByText('Ana')).toBeTruthy();
    expect(hasFocus(/^Languages/)).toBe(true);
  });

  it('signs the profile out of this television', async () => {
    await open({ activeServerUrl: NAS });

    await press('Sign out');

    expect(localStorage.getItem('kroma.accounts')).toBe('[]');
    expect(screen.queryByText('Ana')).toBeNull();
  });

  it('signs out through the server while no server is active', async () => {
    await open({ activeServerUrl: null });

    await press('Sign out');

    expect(logout).toHaveBeenCalledExactlyOnceWith('Ana-access');
    expect(screen.queryByText('Ana')).toBeNull();
  });

  it('leaves for the picker without forgetting the profile', async () => {
    await open({ activeServerUrl: NAS });

    await press('Switch profile');

    expect(screen.queryByText('Ana')).toBeNull();
    expect(localStorage.getItem('kroma.accounts')).toContain('Ana');
  });

  it('leaves out signing out and switching profile on the public demo', async () => {
    await openStage({
      screens: { profileMenu: TvProfileMenu },
      enter: (nav) => nav.go('profileMenu'),
      client,
      signedIn: ANA,
      connection: { activeServerUrl: NAS },
      demo: { reopen: vi.fn() },
    });

    expect(screen.getByText('Ana')).toBeTruthy();
    expect(screen.queryByText('Sign out')).toBeNull();
    expect(screen.queryByText('Switch profile')).toBeNull();
    expect(screen.queryByText('PIN')).toBeNull();
  });

  it('shows nothing once nobody is signed in', async () => {
    await open({ activeServerUrl: NAS }, null);

    expect(screen.queryByRole('button')).toBeNull();
  });
});
