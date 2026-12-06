// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Signed {
  serverUrl: string | null;
  user: { id: string; kids?: boolean } | null;
}

const session = vi.hoisted((): Signed => ({ serverUrl: null, user: null }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => session }));

const { useDownloadAccount } = await import('./account.hook');

beforeEach(() => {
  session.serverUrl = 'https://attic';
  session.user = { id: 'u1' };
});

describe('useDownloadAccount', () => {
  it('answers for the signed-in account on its server', () => {
    const { result } = renderHook(() => useDownloadAccount());

    expect(result.current).toEqual({ serverUrl: 'https://attic', userId: 'u1', kids: false });
  });

  it('marks a Kids session', () => {
    session.user = { id: 'u3', kids: true };

    const { result } = renderHook(() => useDownloadAccount());

    expect(result.current?.kids).toBe(true);
  });

  it('answers for nobody when signed out or without a server', () => {
    session.user = null;
    const signedOut = renderHook(() => useDownloadAccount());
    session.user = { id: 'u1' };
    session.serverUrl = null;
    const serverless = renderHook(() => useDownloadAccount());

    expect(signedOut.result.current).toBeNull();
    expect(serverless.result.current).toBeNull();
  });

  it('keeps the same account while the session holds the same values', () => {
    const { result, rerender } = renderHook(() => useDownloadAccount());
    const first = result.current;
    session.user = { id: 'u1' };

    rerender();

    expect(result.current).toBe(first);
  });
});
