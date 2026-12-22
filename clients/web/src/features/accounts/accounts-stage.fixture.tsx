import { type StoredSession, UserId } from '@kromatv/client/accounts';
import { ConfirmHost } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import type { AuthValue } from '#web/shared/lib/providers/auth-context';
import {
  nothing,
  sessionOf,
  settled,
  showOnStage,
} from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

/** An account remembered on this device, whose access token is `<name>-access`. */
export function remembered(name: string, permissions: string[] = []): StoredSession {
  return {
    accessToken: `${name}-access`,
    user: {
      id: UserId.parse(name),
      email: `${name}@kroma.test`,
      username: name,
      createdAt: '2026-01-01T00:00:00Z',
      hasPin: false,
      permissions,
      libraries: null,
    },
  };
}

interface Visit {
  client?: object;
  auth?: Partial<AuthValue>;
}

/** Shows `ui` to a visitor, with `client` as the server and `auth` as the
 * session. Hands back the router, for where the page went. */
export function showPage(ui: ReactNode, { client = {}, auth = {} }: Visit = {}) {
  const runtime = createWebTestRuntime(client);
  return showOnStage(ui, {
    runtime,
    session: sessionOf(runtime.client, auth),
    around: (page) => <ConfirmHost>{page}</ConfirmHost>,
  });
}

/** Makes this browser one that can prompt for a passkey, until the globals are
 * unstubbed. */
export function withPasskeys(credentials: { create?: object; get?: object } = {}) {
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('PublicKeyCredential', nothing);
  vi.stubGlobal('navigator', {
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120 Safari/537.36',
    credentials: { create: settled, get: settled, ...credentials },
  });
}
