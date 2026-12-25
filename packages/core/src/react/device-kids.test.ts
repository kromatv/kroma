// @vitest-environment jsdom

import { type AuthResult, type KidsProfile, UserId } from '@kromatv/client/accounts';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RememberedAccount } from '../auth/kids';
import { useDeviceKids } from './device-kids.hook';

const HOME = 'http://nas.lan:4040';

const account = (name: string): RememberedAccount => ({
  serverUrl: HOME,
  accessToken: `${name}-access`,
  user: { id: name },
});

const kid = (name: string): KidsProfile => ({ id: UserId.parse(name), username: name });

function server() {
  const answers = new Map<string, (kids: KidsProfile[]) => void>();
  const opened: AuthResult = {
    token: 'kid-token',
    accessToken: 'kid-access',
    user: {
      id: UserId.parse('leo'),
      email: '',
      username: 'leo',
      createdAt: '',
      hasPin: false,
      permissions: [],
      libraries: null,
    },
  };
  const open = vi.fn(async () => opened);
  const list = (access: string) =>
    new Promise<KidsProfile[]>((resolve) => answers.set(access, resolve));
  const host = { kidsOf: () => ({ list, open }), onOpened: vi.fn() };
  const answer = (name: string, kids: KidsProfile[]) =>
    act(async () => answers.get(`${name}-access`)?.(kids));
  return { host, answer, open, opened };
}

describe('the Kids profiles a picker offers', () => {
  it('offers what the server lists, and opens one with the access of its member', async () => {
    const { host, answer, open, opened } = server();
    const accounts = [account('ana')];
    const { result } = renderHook(() => useDeviceKids(accounts, host));
    expect(result.current.offered).toEqual([]);

    await answer('ana', [kid('leo')]);
    expect(result.current.offered.map(({ profile }) => profile.username)).toEqual(['leo']);
    await Promise.all(result.current.offered.map(result.current.open));

    expect(open).toHaveBeenCalledWith('ana-access', 'leo');
    expect(host.onOpened).toHaveBeenCalledWith(opened, HOME);
  });

  it('forgets the answer for accounts that are no longer the ones here', async () => {
    const { host, answer } = server();
    const { result, rerender } = renderHook(({ accounts }) => useDeviceKids(accounts, host), {
      initialProps: { accounts: [account('ana')] },
    });

    rerender({ accounts: [account('zoe')] });
    await answer('zoe', [kid('noah')]);
    await answer('ana', [kid('leo')]);

    expect(result.current.offered.map(({ profile }) => profile.username)).toEqual(['noah']);
  });
});
