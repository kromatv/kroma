import { RoomMember, Watcher } from '@kromatv/client/together';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

const inputHost = createInputTestHost();

const BROWSER = { formFactor: 'browser' } as const;

/** Someone who may watch with the viewer, as the server lists them. */
export function watcher(userId: string, name: string): Watcher {
  return Watcher.parse({ userId, name, avatarUrl: null });
}

/** Someone in a room, as its frames list them. */
export function member(userId: string, name: string, state = 'watching'): RoomMember {
  return RoomMember.parse({ ...watcher(userId, name), state });
}

interface Drawn {
  people?: readonly Watcher[];
  invite?: (roomId: string, userIds: readonly string[]) => Promise<void>;
}

/** Draws `ui` in English inside a web player's providers, as a browser: a server listing
 *  `people` as the ones who may watch, and `invite` answering the invite call,
 *  by default with nothing. Answers the invite spy. */
export function drawn(ui: ReactNode, { people = [], invite }: Drawn = {}) {
  const sent = vi.fn(invite ?? (() => Promise.resolve()));
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(Response.json(people))),
  );
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const runtime = createWebTestRuntime({ together: { invite: sent } }, () => cache);
  inputHost.render(
    <WebRuntimeProvider value={runtime}>
      <QueryClientProvider client={cache}>
        <I18nProvider locale="en">
          <KitProvider config={BROWSER}>{ui}</KitProvider>
        </I18nProvider>
      </QueryClientProvider>
    </WebRuntimeProvider>,
  );
  return sent;
}

/** Press `control` as a pointer would, past the guard a panel arms as it opens. */
export function press(control: HTMLElement) {
  inputHost.clearPressGuard();
  fireEvent.click(control);
}
