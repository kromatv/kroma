import type { User } from '@kromatv/client/accounts';
import { fakeClient, signedInUser } from '@kromatv/client/test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const update = vi.fn();
const session = vi.hoisted((): { user: User | null; setUser: (user: User) => void } => ({
  user: null,
  setUser: (user) => {
    session.user = user;
  },
}));
vi.mock('#mobile/lib/session', () => ({
  useSession: () => session,
  useClient: () => fakeClient({ accounts: { update } }),
}));

const { useTimeFormatPref } = await import('./time-format-pref.hook');
const { unsentPreferences } = await import('./unsent-preferences');

function onPhone(queryClient = new QueryClient()) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, ...renderHook(() => useTimeFormatPref(), { wrapper }) };
}

beforeEach(() => {
  update.mockReset().mockResolvedValue(signedInUser());
  session.user = signedInUser({ timeFormat: null });
});

describe('the time format picked on the phone', () => {
  it('is kept with the account', async () => {
    const { result, queryClient } = onPhone();

    await result.current?.choose('24h');

    expect(result.current?.value).toBe('auto');
    expect(session.user?.timeFormat).toBe('24h');
    expect(update).toHaveBeenCalledExactlyOnceWith({ timeFormat: '24h' });
    expect(unsentPreferences(queryClient)).toBeNull();
  });

  it('stays while the server is out of reach, to be sent later', async () => {
    update.mockRejectedValue(new TypeError('Network request failed'));
    const { result, queryClient } = onPhone();

    await result.current?.choose('12h');

    expect(session.user?.timeFormat).toBe('12h');
    expect(unsentPreferences(queryClient)).toEqual({ timeFormat: '12h' });
  });

  it.each([null, signedInUser()])('is not offered where no server keeps it', (user) => {
    session.user = user;

    expect(onPhone().result.current).toBeNull();
  });
});
