import { asksOf, keepAsks, keepsAsks } from './kept-asks';

const OPENING_MS = 2500;
const HELD_MS = 5000;
const CONSOLE_CALLS = '/api/admin/';

interface Held {
  authorization: string | null;
  answer: Promise<Response | null>;
}

interface Asked {
  base: string;
  path: string;
  headers: Headers;
}

/** What the pages of the console ask the server for, learnt from one opening
 * to the next. The page a document opens on teaches the calls of the console
 * alone: the others come mixed with what the whole app asks as it starts. */
export interface PageAsks {
  /** `fetch`, which hands out what `askFor` asked, each answer once. */
  fetch: typeof globalThis.fetch;
  /** Asks at once for all that `page` asked when it last opened here. */
  askFor(page: string): void;
}

const methodOf = (input: RequestInfo | URL, init?: RequestInit) =>
  init?.method ?? (input instanceof Request ? input.method : 'GET');

function askedBy(input: RequestInfo | URL, init?: RequestInit): Asked | null {
  const headers = new Headers(init?.headers);
  const address = new URL(input instanceof Request ? input.url : input, location.origin);
  const at = address.pathname.indexOf('/api/');
  if (at < 0 || headers.has('If-None-Match')) {
    return null;
  }
  const path = address.pathname.slice(at) + address.search;
  return { base: address.origin + address.pathname.slice(0, at), path, headers };
}

function notebook() {
  const entry = globalThis.window?.location.pathname;
  let page: string | undefined;
  let hasMoved = false;
  let asks: Set<string> | null = null;

  const open = (opened: string) => {
    const seen = new Set<string>();
    setTimeout(() => {
      keepAsks(opened, [...seen]);
      asks = asks === seen ? null : asks;
    }, OPENING_MS);
    return seen;
  };

  return (path: string) => {
    if (location.pathname !== page) {
      page = location.pathname;
      hasMoved ||= page !== entry;
      asks = keepsAsks(page) ? open(page) : null;
    }
    if (hasMoved || path.startsWith(CONSOLE_CALLS)) {
      asks?.add(path);
    }
  };
}

function shelf() {
  const held = new Map<string, Held>();
  return {
    has: (path: string) => held.has(path),
    clear: () => held.clear(),
    put(path: string, one: Held) {
      held.set(path, one);
      setTimeout(() => {
        if (held.get(path) === one) {
          held.delete(path);
        }
      }, HELD_MS);
    },
    take({ path, headers }: Asked) {
      const one = held.get(path);
      held.delete(path);
      return one?.authorization === headers.get('Authorization') ? one.answer : null;
    },
  };
}

const usable = (answer: Response) => (answer.ok ? answer : null);

function ahead(path: string, { base, headers }: Asked, fetchFn: typeof globalThis.fetch): Held {
  const answer = fetchFn(base + path, { headers }).then(usable, () => null);
  return { authorization: headers.get('Authorization'), answer };
}

/** `fetchFn` for a client whose console pages wait for one round trip instead
 * of several: what a page asks one answer after another is asked at once the
 * next time, as soon as somebody is about to open it. A write empties what is
 * held, so a page never shows what was there before it. */
export function createPageAsks(fetchFn: typeof globalThis.fetch): PageAsks {
  const note = notebook();
  const held = shelf();
  let last: Asked | undefined;

  const answerTo = (asked: Asked) => {
    last = asked.headers.has('Authorization') ? asked : last;
    note(asked.path);
    return held.take(asked);
  };

  return {
    async fetch(input, init) {
      const send = () => fetchFn(input, init);
      if (methodOf(input, init) !== 'GET') {
        held.clear();
        return send().finally(held.clear);
      }
      const asked = askedBy(input, init);
      return (asked && (await answerTo(asked))) ?? send();
    },
    askFor(page) {
      const asked = last;
      if (asked) {
        asksOf(page)
          .filter((path) => !held.has(path))
          .forEach((path) => held.put(path, ahead(path, asked, fetchFn)));
      }
    },
  };
}
