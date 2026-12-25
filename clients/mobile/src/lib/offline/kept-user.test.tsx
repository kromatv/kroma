// @vitest-environment jsdom

import { UserId } from '@kromatv/client/accounts';
import { signedInUser } from '@kromatv/client/test';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MobileAccount } from '#mobile/lib/storage';

vi.mock(
  'expo-file-system/legacy',
  async () => (await import('./fake-disk.fixture')).fakeFileSystem,
);

const { offlineProfile, useKeepUser } = await import('./kept-user');
const { disk } = await import('./fake-disk.fixture');

const OWNER = { serverUrl: 'https://kroma.test', userId: 'mia' };
const MIAS_FILE = 'file:///docs/kroma-offline/https_kroma_test-mia/user.json';

const MIA = UserId.parse('mia');

const mia = signedInUser({ id: MIA, username: 'Mia', kids: true, language: 'fr' });

const account: MobileAccount = {
  serverUrl: 'https://kroma.test',
  accessToken: 'mia-access',
  user: {
    id: MIA,
    username: 'Mia',
    email: 'mia@kroma.test',
    avatarUrl: null,
    hasPin: false,
    permissions: [],
  },
};

afterEach(() => {
  disk.files.clear();
});

describe('the profile kept for the server being out of reach', () => {
  it('is written each time the session gets the profile', async () => {
    renderHook(() => useKeepUser(OWNER, mia));

    await waitFor(() => expect(disk.files.has(MIAS_FILE)).toBe(true));

    expect(JSON.parse(disk.files.get(MIAS_FILE) ?? '{}')).toEqual(mia);
  });

  it('is not written with nobody signed in', async () => {
    renderHook(() => useKeepUser(null, null));
    await Promise.resolve();

    expect(disk.files.size).toBe(0);
  });

  it('opens a remembered account as the whole profile, Kids flag and language included', async () => {
    disk.files.set(MIAS_FILE, JSON.stringify(mia));

    expect(await offlineProfile(account)).toEqual(mia);
  });

  it('falls back to what the account list remembers when nothing was kept', async () => {
    expect(await offlineProfile(account)).toEqual({ ...account.user, createdAt: '' });
  });
});
