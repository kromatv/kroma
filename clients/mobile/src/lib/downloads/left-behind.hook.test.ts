// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadOwner } from './store';

interface Kept {
  itemId: string;
  owners: DownloadOwner[];
  sizeBytes: number;
}

const phone = vi.hoisted(() => ({
  accounts: new Array<{ serverUrl: string; user: { id: string } }>(),
  everyone: new Array<Kept>(),
  drop: vi.fn((_ids: readonly string[]) => Promise.resolve()),
}));

vi.mock('#mobile/lib/session', () => ({ useSession: () => ({ accounts: phone.accounts }) }));
vi.mock('./downloads', () => ({
  useDownloads: () => ({ everyone: phone.everyone, drop: phone.drop }),
}));

const { useLeftBehind } = await import('./left-behind.hook');

function entry(itemId: string, userId: string, sizeBytes: number): Kept {
  return { itemId, owners: [{ serverUrl: 'https://attic', userId }], sizeBytes };
}

beforeEach(() => {
  phone.accounts = [{ serverUrl: 'https://attic', user: { id: 'u1' } }];
  phone.everyone = [entry('mine', 'u1', 10), entry('gone', 'u2', 20), entry('also', 'u3', 30)];
  phone.drop.mockClear();
});

describe('useLeftBehind', () => {
  it('counts the downloads of accounts the phone no longer remembers', () => {
    const { result } = renderHook(() => useLeftBehind());

    expect(result.current.entries.map((e) => e.itemId)).toEqual(['gone', 'also']);
    expect(result.current.bytes).toBe(50);
  });

  it('drops only those downloads', async () => {
    const { result } = renderHook(() => useLeftBehind());

    await result.current.drop();

    expect(phone.drop).toHaveBeenCalledWith(['gone', 'also']);
  });

  it('counts nothing before the remembered accounts are read', () => {
    phone.accounts = [];

    const { result } = renderHook(() => useLeftBehind());

    expect(result.current.entries).toEqual([]);
  });
});
