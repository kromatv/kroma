import type { KromaClient } from '@kromatv/client';
import { fakeClient } from '@kromatv/client/test';
import type { ServerEvent } from '@kromatv/client/events';
import type { FlagValues } from '@kromatv/client/flags';
import { FlagsProvider } from '@kromatv/core/react';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createEventTap } from '#tv/shared/events/event-tap';
import { ConnectionProvider } from '#tv/shared/providers/connection';
import { connectionWith } from '#tv/shared/providers/connection.fixture';
import { useFlagsRefresh } from './use-flags-refresh.hook';

const hello = (flags: FlagValues): ServerEvent => ({ type: 'hello', version: '9', flags });

function television(client: KromaClient | null) {
  const events = createEventTap();
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <ConnectionProvider value={connectionWith({ client, events })}>
      <FlagsProvider value={{ watchTogether: true }}>{children}</FlagsProvider>
    </ConnectionProvider>
  );
  return { events, ...renderHook(useFlagsRefresh, { wrapper }) };
}

describe('the features of a television', () => {
  it('are asked for again when one changes hands, until the app is left', () => {
    const refreshSession = vi.fn(async () => undefined);
    const { events, unmount } = television(Object.assign(fakeClient(), { refreshSession }));

    events.opened();
    events.heard(hello({ watchTogether: true }));
    const same = refreshSession.mock.calls.length;
    events.heard({ type: 'flags.updated' });
    events.heard(hello({ watchTogether: false }));
    unmount();
    events.heard({ type: 'flags.updated' });

    expect(same).toBe(0);
    expect(refreshSession).toHaveBeenCalledTimes(2);
  });

  it('are left alone with no server', () => {
    const { events } = television(null);

    expect(() => events.heard({ type: 'flags.updated' })).not.toThrow();
  });
});
