import { UserId } from '@kromatv/client/accounts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MobileAccount } from '#mobile/lib/storage';

vi.mock(
  'expo-file-system/legacy',
  async () => (await import('./fake-disk.fixture')).fakeFileSystem,
);

const { accountFolder, ownerOf, sweepAccountFolders } = await import('./account-folder');
const { disk } = await import('./fake-disk.fixture');

const ROOT = 'file:///docs/kroma-offline/';

function remembered(userId: string): MobileAccount {
  return {
    serverUrl: 'https://kroma.test',
    accessToken: `${userId}-access`,
    user: {
      id: UserId.parse(userId),
      username: userId,
      email: '',
      avatarUrl: null,
      hasPin: false,
      permissions: [],
    },
  };
}

afterEach(() => {
  disk.files.clear();
});

describe('the folder an account keeps its files in', () => {
  it('is named after the server and the account', () => {
    expect(accountFolder(ownerOf(remembered('anna')))).toBe(`${ROOT}https_kroma_test-anna/`);
  });

  it('differs between two accounts of one server', () => {
    const anna = accountFolder(ownerOf(remembered('anna')));

    expect(accountFolder(ownerOf(remembered('ben')))).not.toBe(anna);
  });
});

describe('sweeping the folders of forgotten accounts', () => {
  it('deletes what the phone kept for an account it no longer remembers', async () => {
    disk.files.set(`${ROOT}https_kroma_test-anna/queries.json`, '{}');
    disk.files.set(`${ROOT}https_kroma_test-ben/queries.json`, '{}');
    disk.files.set(`${ROOT}https_kroma_test-ben/user.json`, '{}');

    await sweepAccountFolders([remembered('anna')]);

    expect([...disk.files.keys()]).toEqual([`${ROOT}https_kroma_test-anna/queries.json`]);
  });

  it('does nothing on a phone that kept nothing yet', async () => {
    await expect(sweepAccountFolders([remembered('anna')])).resolves.toBeUndefined();
  });
});
