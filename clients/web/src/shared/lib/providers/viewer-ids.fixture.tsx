import { type User, UserId } from '@kromatv/client/accounts';
import { recordingClient } from '@kromatv/client/test';
import { onScreen } from '@kromatv/ui/testing';
import { renderHook } from '@testing-library/react';
import type { ComponentType, ReactNode } from 'react';
import { AuthContext } from './auth-context';
import { sessionOf } from './page-stage.fixture';
import { createWebTestClient } from './web-runtime.fixture';

export function viewer(id: string): User {
  return {
    id: UserId.parse(id),
    email: `${id}@kroma.tv`,
    username: id,
    permissions: [],
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  };
}

/** A server that holds a list of titles for whoever asks, or fails to say it, and
 * takes the changes sent to it unless it `refuses` them. */
export interface TitleServer {
  held: string[] | null;
  refuses?: boolean;
}

interface Opened<T> {
  hook: () => T;
  Provider: ComponentType<Readonly<{ children: ReactNode }>>;
  session?: { user: User | null; ready?: boolean };
}

const REFUSED = { ok: false, status: 500 };

/** What `hook` sees under `Provider`, for the viewer signed in to `server`. */
export function openForViewer<T>(
  server: TitleServer,
  { hook, Provider, session = { user: viewer('ada') } }: Opened<T>,
) {
  const { client, calls } = recordingClient((_url, init) => {
    if (init?.method && init.method !== 'GET') {
      return server.refuses ? REFUSED : {};
    }
    return server.held ? { json: server.held } : REFUSED;
  });
  const owned = createWebTestClient(client);
  let value = sessionOf(owned, session);
  const { result, rerender, unmount } = renderHook(hook, {
    wrapper: ({ children }) =>
      onScreen(
        <AuthContext.Provider value={value}>
          <Provider>{children}</Provider>
        </AuthContext.Provider>,
      ),
  });
  return {
    result,
    unmount,
    sent: () => calls.map((call) => `${call.method} ${call.path}`),
    becomes(user: User | null) {
      value = sessionOf(owned, { user });
      rerender();
    },
  };
}
