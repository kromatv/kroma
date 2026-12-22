import type { StoredSession } from '@kromatv/client/accounts';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import type { AuthValue } from '#web/shared/lib/providers/auth-context';
import {
  nothing,
  person,
  settled,
  showOnStage,
} from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

/** An account remembered on this device, whose access token is `<name>-access`. */
export function remembered(name: string, permissions?: string[]): StoredSession {
  return { accessToken: `${name}-access`, user: person(name, permissions) };
}

interface Visit {
  client?: object;
  auth?: Partial<AuthValue>;
}

/** Shows `ui` to a visitor, with `client` as the server and `auth` as the
 * session. Hands back the router, for where the page went. */
export function showPage(ui: ReactNode, { client = {}, auth }: Visit = {}) {
  return showOnStage(ui, { runtime: createWebTestRuntime(client), auth });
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
