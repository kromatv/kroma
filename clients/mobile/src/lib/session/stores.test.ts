// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const saveAccounts = vi.hoisted(() =>
  vi.fn<(accounts: unknown[]) => Promise<undefined>>(async () => undefined),
);
const saveServers = vi.hoisted(() =>
  vi.fn<(accounts: unknown[]) => Promise<undefined>>(async () => undefined),
);
const saveRemoved = vi.hoisted(() =>
  vi.fn<(removed: unknown[]) => Promise<undefined>>(async () => undefined),
);
vi.mock('#mobile/lib/storage', () => ({ saveAccounts, saveServers, saveRemoved }));

import type { MobileAccount, ServerEntry } from '#mobile/lib/storage';
import { sameAccount, useAccountStore, useRemovedStore, useServerStore } from './stores';

const account = (serverUrl: string, id: string): MobileAccount =>
  ({ serverUrl, accessToken: 't', user: { id, username: id } }) as MobileAccount;

const server = (url: string, over: Partial<ServerEntry> = {}): ServerEntry => ({
  url,
  lastUsedAt: 1,
  ...over,
});

describe('sameAccount', () => {
  it('matches only when BOTH the server and the user agree', () => {
    const a = account('https://one', 'u1');
    expect(sameAccount(a, 'https://one', 'u1')).toBe(true);
    expect(sameAccount(a, 'https://two', 'u1')).toBe(false);
    expect(sameAccount(a, 'https://one', 'u2')).toBe(false);
  });
});

describe('useAccountStore', () => {
  it('starts empty', () => {
    const { result } = renderHook(() => useAccountStore());
    expect(result.current.accounts).toEqual([]);
    expect(result.current.ref.current).toEqual([]);
  });

  it('persist updates state, the ref and device storage together', () => {
    const { result } = renderHook(() => useAccountStore());
    const next = [account('https://one', 'u1')];
    act(() => result.current.persist(next));

    expect(result.current.accounts).toEqual(next);
    expect(result.current.ref.current).toEqual(next);
    expect(saveAccounts).toHaveBeenCalledWith(next);
  });

  it('hydrate seeds without writing back', () => {
    const { result } = renderHook(() => useAccountStore());
    act(() => result.current.hydrate([account('https://one', 'u1')]));

    expect(result.current.accounts).toHaveLength(1);
    expect(result.current.ref.current).toHaveLength(1);
    expect(saveAccounts).not.toHaveBeenCalled();
  });

  it('forget drops exactly one profile', () => {
    const { result } = renderHook(() => useAccountStore());
    act(() =>
      result.current.hydrate([
        account('https://one', 'u1'),
        account('https://one', 'u2'),
        account('https://two', 'u1'),
      ]),
    );
    act(() => result.current.forget('https://one', 'u1'));

    expect(result.current.accounts.map((a) => `${a.serverUrl}|${a.user.id}`)).toEqual([
      'https://one|u2',
      'https://two|u1',
    ]);
    expect(saveAccounts).toHaveBeenCalledTimes(1);
  });

  it('forgetting something absent still persists the unchanged list', () => {
    const { result } = renderHook(() => useAccountStore());
    act(() => result.current.hydrate([account('https://one', 'u1')]));
    act(() => result.current.forget('https://nope', 'u9'));
    expect(result.current.accounts).toHaveLength(1);
  });
});

describe('useServerStore', () => {
  it('persist updates state, the ref and device storage together', () => {
    const { result } = renderHook(() => useServerStore());
    const next = [server('https://a')];
    act(() => result.current.persist(next));
    expect(result.current.servers).toEqual(next);
    expect(result.current.ref.current).toEqual(next);
    expect(saveServers).toHaveBeenCalledWith(next);
  });

  it('hydrate seeds without writing back', () => {
    const { result } = renderHook(() => useServerStore());
    act(() => result.current.hydrate([server('https://a')]));
    expect(result.current.servers).toHaveLength(1);
    expect(saveServers).not.toHaveBeenCalled();
  });

  it('touch moves a known server to the front and keeps its name', () => {
    const { result } = renderHook(() => useServerStore());
    act(() =>
      result.current.hydrate([server('https://a', { name: 'Attic' }), server('https://b')]),
    );
    act(() => result.current.touch('https://b'));

    expect(result.current.servers.map((s) => s.url)).toEqual(['https://b', 'https://a']);
    expect(result.current.servers.find((s) => s.url === 'https://a')?.name).toBe('Attic');
  });

  it('touch keeps the existing name when none is supplied', () => {
    const { result } = renderHook(() => useServerStore());
    act(() => result.current.hydrate([server('https://a', { name: 'Attic' })]));
    act(() => result.current.touch('https://a'));
    expect(result.current.servers[0]?.name).toBe('Attic');
  });

  it('touch adopts a fresher name when one is supplied', () => {
    const { result } = renderHook(() => useServerStore());
    act(() => result.current.hydrate([server('https://a', { name: 'Old' })]));
    act(() => result.current.touch('https://a', 'New'));
    expect(result.current.servers[0]?.name).toBe('New');
  });

  it('touch adds a server it has never seen', () => {
    const { result } = renderHook(() => useServerStore());
    act(() => result.current.touch('https://new', 'Fresh'));
    expect(result.current.servers).toHaveLength(1);
    expect(result.current.servers[0]).toMatchObject({ url: 'https://new', name: 'Fresh' });
  });

  it('touch does not duplicate a server it already holds', () => {
    const { result } = renderHook(() => useServerStore());
    act(() => result.current.hydrate([server('https://a')]));
    act(() => result.current.touch('https://a'));
    expect(result.current.servers).toHaveLength(1);
  });

  it('rename writes when the name actually changes', () => {
    const { result } = renderHook(() => useServerStore());
    act(() => result.current.hydrate([server('https://a', { name: 'Old' })]));
    act(() => result.current.rename('https://a', 'New'));
    expect(result.current.servers[0]?.name).toBe('New');
    expect(saveServers).toHaveBeenCalledTimes(1);
  });

  it('rename leaves every other saved server untouched', () => {
    const { result } = renderHook(() => useServerStore());
    act(() =>
      result.current.hydrate([
        server('https://a', { name: 'Old' }),
        server('https://b', { name: 'Salon' }),
      ]),
    );
    act(() => result.current.rename('https://a', 'New'));
    expect(result.current.servers.map((s) => s.name)).toEqual(['New', 'Salon']);
  });

  it('rename is a NO-OP when the name is unchanged', () => {
    const { result } = renderHook(() => useServerStore());
    act(() => result.current.hydrate([server('https://a', { name: 'Same' })]));
    act(() => result.current.rename('https://a', 'Same'));
    expect(saveServers).not.toHaveBeenCalled();
  });

  it('rename ignores a server it does not hold', () => {
    const { result } = renderHook(() => useServerStore());
    act(() => result.current.hydrate([server('https://a')]));
    act(() => result.current.rename('https://nope', 'X'));
    expect(saveServers).not.toHaveBeenCalled();
  });
  it('forget drops one server and keeps the others', () => {
    const { result } = renderHook(() => useServerStore());
    act(() => result.current.hydrate([server('https://a'), server('https://b')]));

    act(() => result.current.forget('https://a'));

    expect(result.current.servers.map((s) => s.url)).toEqual(['https://b']);
    expect(saveServers).toHaveBeenCalledExactlyOnceWith([server('https://b')]);
  });
});

describe('useRemovedStore', () => {
  const kid = { serverUrl: 'https://one', userId: 'kid' };

  it('starts with what the phone kept, without writing it back', () => {
    const { result } = renderHook(() => useRemovedStore());

    act(() => result.current.hydrate([kid]));

    expect(result.current.removed).toEqual([kid]);
    expect(saveRemoved).not.toHaveBeenCalled();
  });

  it('adds a profile once, however often it is taken off', () => {
    const { result } = renderHook(() => useRemovedStore());

    act(() => result.current.add(kid));
    act(() => result.current.add({ ...kid, userId: 'ben' }));
    act(() => result.current.add({ ...kid }));

    expect(result.current.removed).toEqual([{ ...kid, userId: 'ben' }, kid]);
    expect(saveRemoved).toHaveBeenLastCalledWith([{ ...kid, userId: 'ben' }, kid]);
  });

  it('puts back the profiles of one server, and only writes when there were some', () => {
    const other = { ...kid, serverUrl: 'https://two' };
    const { result } = renderHook(() => useRemovedStore());
    act(() => result.current.hydrate([kid, other]));

    act(() => result.current.restore('https://three'));
    expect(saveRemoved).not.toHaveBeenCalled();

    act(() => result.current.restore('https://one'));

    expect(result.current.removed).toEqual([other]);
    expect(saveRemoved).toHaveBeenCalledExactlyOnceWith([other]);
  });
});
