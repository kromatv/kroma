import type { KromaClient } from '@kromatv/client';
import { recordingClient } from '@kromatv/client/test';
import { createI18n, type TVars } from '@kromatv/i18n';
import { I18nContext, type I18nValue } from '@kromatv/i18n/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { AdminHostProvider, type AdminHostValue } from './admin/context';
import { ModuleScope } from './scope';

/** A translator that answers with the key, followed by its variables as JSON
 *  when it has any: `echoT('a.b', { n: 2 })` is `a.b {"n":2}`. It is what
 *  `useT` answers under {@link moduleHost}. */
export function echoT(key: string, vars?: TVars): string {
  return vars ? `${key} ${JSON.stringify(vars)}` : key;
}

/** What a test answers the API with, by route: the verb and the path a
 *  module's API names (`'POST /acquisition/search'`), or a core endpoint's
 *  path after `/api`. A value is the JSON the server sends back, parsed by the
 *  caller's schema as a real answer is; an `Error` is a 500 whose `{ error }`
 *  carries its message. A route left out answers 404. */
export type Answers = Readonly<Record<string, unknown>>;

/** A request the code under test sent, named by the route {@link Answers} uses. */
export interface SentRequest {
  route: string;
  body: unknown;
}

/** What only some shells lend a module page. */
export type LentByShell = Pick<AdminHostValue, 'openMediaInfo' | 'openShop'>;

export interface ModuleHost {
  wrapper: (props: Readonly<{ children: ReactNode }>) => ReactNode;
  requests: readonly SentRequest[];
  emit: (type: string, fields?: object) => void;
}

interface ListeningSocket {
  onmessage: ((message: { data: string }) => void) | null;
}

const API_BASE = 'http://kroma.test';
const MODULE_ID = 'tv.kroma.test';
const SESSION = 'test-session';
const MOUNT = /^\/api(?:\/admin\/m\/[^/]+)?/;
const NOT_FOUND = { ok: false, status: 404 };

const ECHO: I18nValue = {
  i18n: createI18n({ catalogs: { en: {} }, defaultLocale: 'en' }),
  locale: 'en',
  version: 0,
  translator: () => echoT,
  setLocale: () => undefined,
};

function routeOf(url: string, init?: RequestInit): string {
  const { pathname, search } = new URL(url);
  return `${init?.method ?? 'GET'} ${pathname.replace(MOUNT, '')}${search}`;
}

function bodyOf(init?: RequestInit): unknown {
  return typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body;
}

function reply(answer: unknown) {
  return answer instanceof Error
    ? { ok: false, status: 500, json: { error: answer.message } }
    : { json: answer };
}

function answering(answers: Answers, requests: SentRequest[]) {
  return (url: string, init?: RequestInit) => {
    const route = routeOf(url, init);
    requests.push({ route, body: bodyOf(init) });
    return Object.hasOwn(answers, route) ? reply(answers[route]) : NOT_FOUND;
  };
}

function stubSockets(): Set<ListeningSocket> {
  const sockets = new Set<ListeningSocket>();
  class HostSocket implements ListeningSocket {
    onmessage: ListeningSocket['onmessage'] = null;
    constructor() {
      sockets.add(this);
    }
    close(): void {
      sockets.delete(this);
    }
  }
  vi.stubGlobal('WebSocket', HostSocket);
  return sockets;
}

function hostWrapper(client: KromaClient, lent: LentByShell): ModuleHost['wrapper'] {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const host: AdminHostValue = { ...lent, client, user: null, apiBase: API_BASE };
  return function ModuleHostWrapper({ children }) {
    return (
      <QueryClientProvider client={queries}>
        <I18nContext.Provider value={ECHO}>
          <AdminHostProvider value={host}>
            <ModuleScope id={MODULE_ID}>{children}</ModuleScope>
          </AdminHostProvider>
        </I18nContext.Provider>
      </QueryClientProvider>
    );
  };
}

/** What a module's hooks read from the host that mounts them, so a test runs
 *  the real ones with no mock: `renderHook(useThing, moduleHost(answers))`.
 *  `useT` echoes keys ({@link echoT}), `useFetch` and `usePoll` share a fresh
 *  query cache that never retries, the module's API and the core client answer
 *  from `answers` and log each call in `requests`, and `emit(type, fields)`
 *  reaches every `useServerEvents` under it. `lent` is what the shell lends the
 *  page, nothing by default. Stubs `WebSocket` for the test. */
export function moduleHost(answers: Answers = {}, lent: LentByShell = {}): ModuleHost {
  const requests: SentRequest[] = [];
  const sockets = stubSockets();
  const { client } = recordingClient(answering(answers, requests), { authToken: SESSION });
  const emit = (type: string, fields: object = {}) => {
    for (const socket of sockets) {
      socket.onmessage?.({ data: JSON.stringify({ ...fields, type }) });
    }
  };
  return { wrapper: hostWrapper(client, lent), requests, emit };
}
