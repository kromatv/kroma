// @vitest-environment jsdom

import { UserId } from '@kromatv/client/accounts';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { appEntry, useOfflineOwner } from './app-entry';

describe('appEntry', () => {
  it('waits while the session boots', () => {
    expect(appEntry({ status: 'booting', keptReadsReady: true })).toBe('wait');
  });

  it('sends a signed-out person to sign in', () => {
    expect(appEntry({ status: 'signedOut', keptReadsReady: true })).toBe('signedOut');
  });

  it('waits for the kept reads before drawing a signed-in screen', () => {
    expect(appEntry({ status: 'signedIn', keptReadsReady: false })).toBe('wait');
  });

  it('lets a signed-in person in once the kept reads are back', () => {
    expect(appEntry({ status: 'signedIn', keptReadsReady: true })).toBe('in');
  });
});

const U1 = { id: UserId.parse('u1') };

describe('useOfflineOwner', () => {
  it('names the signed-in user on the client’s server', () => {
    const { result } = renderHook(() => useOfflineOwner({ baseUrl: 'https://kroma.test' }, U1));

    expect(result.current).toEqual({ serverUrl: 'https://kroma.test', userId: 'u1' });
  });

  it('names no one while nobody is signed in', () => {
    const { result } = renderHook(() => useOfflineOwner({ baseUrl: 'https://kroma.test' }, null));

    expect(result.current).toBeNull();
  });

  it('keeps the same owner across renders', () => {
    const client = { baseUrl: 'https://kroma.test' };
    const { result, rerender } = renderHook(() => useOfflineOwner(client, U1));
    const first = result.current;

    rerender();

    expect(result.current).toBe(first);
  });
});
