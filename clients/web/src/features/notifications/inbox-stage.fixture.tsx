import type { Notification } from '@kromatv/client/notifications';
import { screen, waitFor } from '@testing-library/react';
import { expect, vi } from 'vitest';
import { press, sessionOf, showOnStage } from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { NotificationBell } from '#web/features/notifications/panel.component';

const INBOX = 'GET /api/notifications';
const ARCHIVE = 'GET /api/notifications?archived=true';

function shelf(rows: readonly Notification[]) {
  const unread = rows.filter((one) => !one.read).length;
  return { notifications: rows, unread, unseen: unread };
}

/** The notification routes of a server that holds `inbox` and `archived`, both
 *  free to change during a test. A write named in `refused` answers 500, and
 *  one named in `held` never answers. */
export function serveInbox(inbox: readonly Notification[], archived: readonly Notification[] = []) {
  const server = {
    inbox,
    archived,
    refused: new Set<string>(),
    held: new Set<string>(),
    sent: vi.fn<(route: string, body: unknown) => void>(),
  };
  const answer = (route: string) => {
    if (route === INBOX) {
      return shelf(server.inbox);
    }
    return route === ARCHIVE ? shelf(server.archived) : { unread: 0, unseen: 0 };
  };
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    const { pathname, search } = new URL(url);
    const route = `${init?.method ?? 'GET'} ${pathname}${search}`;
    server.sent(route, typeof init?.body === 'string' ? JSON.parse(init.body) : undefined);
    if (server.held.has(route)) {
      return new Promise(() => undefined);
    }
    return Promise.resolve(
      server.refused.has(route)
        ? new Response(null, { status: 500 })
        : Response.json(answer(route)),
    );
  });
  return server;
}

/** Shows the bell on a real router, to a signed-in reader. */
export function showBell() {
  const runtime = createWebTestRuntime({ sessionToken: 'reader-access' });
  return showOnStage(<NotificationBell />, { runtime, session: sessionOf(runtime.client) });
}

/** The drawer, while it is on screen. */
export function drawer(): HTMLElement | null {
  return screen.queryByRole('dialog', { name: 'Notifications' });
}

/** {@link showBell}, with the drawer open on what the server holds. */
export async function openDrawer() {
  const router = await showBell();
  await press(/^Notifications/);
  await waitFor(() => expect(drawer()).not.toBeNull());
  return router;
}
