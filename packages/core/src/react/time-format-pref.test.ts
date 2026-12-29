import type { TimeFormat } from '@kromatv/client/accounts';
import { describe, expect, it, vi } from 'vitest';
import { timeFormatPref } from './time-format-pref';

function prefOf(timeFormat: TimeFormat | null | undefined) {
  const updateUser = vi.fn();
  const updateAccount = vi.fn(async () => undefined);
  const pref = timeFormatPref({ user: { timeFormat }, updateUser, updateAccount });
  return { ...pref, updateUser, updateAccount };
}

describe('the clock an account reads', () => {
  it('is automatic until one is chosen', () => {
    const signedOut = timeFormatPref({ user: null, updateUser: vi.fn(), updateAccount: vi.fn() });

    expect(signedOut.value).toBe('auto');
    expect(prefOf(undefined).value).toBe('auto');
    expect(prefOf(null).value).toBe('auto');
    expect(prefOf('24h').value).toBe('24h');
  });

  it.each([
    { choice: '12h', timeFormat: '12h' },
    { choice: 'auto', timeFormat: null },
  ])('applies $choice at once and tells the account', async ({ choice, timeFormat }) => {
    const { choose, updateUser, updateAccount } = prefOf('24h');

    await choose(choice);

    expect(updateUser).toHaveBeenCalledExactlyOnceWith({ timeFormat });
    expect(updateAccount).toHaveBeenCalledExactlyOnceWith({ timeFormat });
  });

  it('goes back to the one before when the account refuses, and says so', async () => {
    const { choose, updateUser, updateAccount } = prefOf('24h');
    updateAccount.mockRejectedValueOnce(new Error('refused'));

    await expect(choose('12h')).rejects.toThrow('refused');

    expect(updateUser.mock.calls).toEqual([[{ timeFormat: '12h' }], [{ timeFormat: '24h' }]]);
  });
});
