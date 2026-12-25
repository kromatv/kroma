// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({
  signOut: vi.fn(),
  remove: vi.fn((_itemId: string) => Promise.resolve()),
}));

vi.mock('#mobile/lib/session', () => ({ useSession: () => ({ signOut: phone.signOut }) }));
vi.mock('#mobile/lib/downloads', () => ({
  useDownloads: () => ({
    entries: [{ itemId: 'dune' }, { itemId: 'alien' }],
    remove: phone.remove,
  }),
}));

const { useAccountGone } = await import('./account-gone.hook');

afterEach(() => {
  vi.clearAllMocks();
});

describe('useAccountGone', () => {
  it('takes the downloads off the phone, then the account', async () => {
    const { result } = renderHook(useAccountGone);

    await result.current();

    expect(phone.remove.mock.calls).toEqual([['dune'], ['alien']]);
    expect(phone.signOut).toHaveBeenCalledTimes(1);
  });

  it('signs out even when a file will not go', async () => {
    phone.remove.mockRejectedValueOnce(new Error('busy'));
    const { result } = renderHook(useAccountGone);

    await result.current();

    expect(phone.signOut).toHaveBeenCalledTimes(1);
  });
});
