import type { Env } from './env';
import { createApp } from './stats-relay-worker';
import type { Store } from './store';
import { allow } from './test-support';

const COLLECTOR = 'https://stats.kroma.tv';

const untouched = () => {
  throw new Error('a route reached the database around its store');
};

/** The bindings of a collector with no limit and no administrator. */
export function env(overrides: Partial<Env> = {}): Env {
  return {
    STATS_DB: { prepare: untouched, batch: untouched },
    PING_LIMIT: allow(),
    NEW_ID_LIMIT: allow(),
    ...overrides,
  };
}

export function get(path: string, headers: Record<string, string> = {}): Request {
  return new Request(`${COLLECTOR}${path}`, { headers });
}

/** A POST that says how long its body is, as a server's does. */
export function post(path: string, body: unknown, headers: Record<string, string> = {}): Request {
  const json = JSON.stringify(body);
  return new Request(`${COLLECTOR}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'content-length': String(json.length),
      ...headers,
    },
    body: json,
  });
}

/** A POST of `body` as it stands, whose length nobody declared. */
export function undeclared(path: string, body?: string): Request {
  return new Request(`${COLLECTOR}${path}`, { method: 'POST', body });
}

export function send(store: Store, request: Request, overrides: Partial<Env> = {}) {
  return createApp(() => store).fetch(request, env(overrides));
}
