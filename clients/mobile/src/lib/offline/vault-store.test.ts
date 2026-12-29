import { expect, it, vi } from 'vitest';

const app = vi.hoisted(() => ({
  change: (_state: string): void => undefined,
  remove: vi.fn(),
}));

vi.mock('react-native', () => ({
  AppState: {
    addEventListener: (_type: string, listener: (state: string) => void) => {
      app.change = listener;
      return { remove: app.remove };
    },
  },
}));
vi.mock(
  '#mobile/lib/phone-folders',
  async () => (await import('#mobile/lib/phone-folders.fixture')).plainFolders,
);
vi.mock(
  'expo-file-system/legacy',
  async () => (await import('./fake-disk.fixture')).fakeFileSystem,
);

const { QueryVault } = await import('./query-vault');
const { vaultStore } = await import('./vault-store');

const NOW = Date.now();
const FILM_A = { key: ['media', 'a'], data: { id: 'a' }, at: NOW - 1 };
const FILM_B = { key: ['media', 'b'], data: { id: 'b' }, at: NOW };

const vaultOfAnna = () =>
  new QueryVault({ serverUrl: 'https://kroma.test', userId: 'anna' }, '0.1.41 b2');

it('puts each answer in the vault', async () => {
  const vault = vaultOfAnna();

  vaultStore(vault).save([FILM_A, FILM_B]);

  expect(await vault.read()).toEqual([FILM_B, FILM_A]);
});

it('goes on without an answer the phone could not write', async () => {
  const vault = vaultOfAnna();
  const keep = vi.spyOn(vault, 'keep').mockRejectedValue(new Error('no room'));

  vaultStore(vault).save([FILM_A, FILM_B]);
  await Promise.resolve();

  expect(keep).toHaveBeenCalledTimes(2);
});

it('says when the app leaves the screen, then trims the vault', () => {
  const vault = vaultOfAnna();
  const trim = vi.spyOn(vault, 'trim').mockResolvedValue(undefined);
  const leaving = vi.fn();
  const stop = vaultStore(vault).onLeaving(leaving);

  app.change('active');
  const whileOpen = leaving.mock.calls.length + trim.mock.calls.length;
  app.change('background');
  stop();

  expect(whileOpen).toBe(0);
  expect(leaving).toHaveBeenCalledBefore(trim);
  expect(trim).toHaveBeenCalledTimes(1);
  expect(app.remove).toHaveBeenCalledTimes(1);
});
