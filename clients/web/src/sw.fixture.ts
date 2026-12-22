// The service worker is a classic script, not a module, so these tests evaluate
// it against a fake `self` and drive the listeners it registered.
import { standaloneOptions } from '@kromatv/bundler/standalone-script';
import { build } from 'esbuild';
import { swScript } from '../sw.build';

type Listener = (event: unknown) => void;

export type Shown = { title: string; options: Record<string, unknown> };

export interface Harness {
  fire: (type: string, event: object) => Promise<void>;
  shown: Shown[];
  fetches: Array<{ url: string; init?: RequestInit }>;
  opened: string[];
  focused: number;
  navigated: string[];
  clients: Array<Record<string, unknown>>;
  setFetch: (impl: (url: string, init?: RequestInit) => Promise<unknown>) => void;
  keepPushKeys: (text: string) => void;
}

// Bundled from source with the same options the build ships, rather than read
// out of public/, where the artefact only exists if somebody ran a build.
const [output] = (await build({ ...standaloneOptions(swScript), outfile: undefined, write: false }))
  .outputFiles;
if (!output) {
  throw new Error('esbuild produced no service worker to test');
}
const SOURCE = output.text;

const respondOk = () => Promise.resolve({ ok: true });

export function load(clientList: Array<Record<string, unknown>> = []): Harness {
  const listeners = new Map<string, Listener>();
  const shown: Shown[] = [];
  const fetches: Array<{ url: string; init?: RequestInit }> = [];
  const opened: string[] = [];
  const navigated: string[] = [];
  const state = { focused: 0 };
  let fetchImpl: (url: string, init?: RequestInit) => Promise<unknown> = respondOk;

  let pending: Promise<unknown> = Promise.resolve();

  const clients = clientList.map((c) => ({
    ...c,
    focus: () => {
      state.focused += 1;
      return Promise.resolve();
    },
    navigate:
      c.navigate ??
      ((url: string) => {
        navigated.push(url);
        return Promise.resolve();
      }),
  }));

  const self = {
    location: { origin: 'https://kroma.test' },
    skipWaiting: () => {},
    addEventListener: (type: string, fn: Listener) => listeners.set(type, fn),
    registration: {
      showNotification: (title: string, options: Record<string, unknown>) => {
        shown.push({ title, options });
        return Promise.resolve();
      },
    },
    clients: {
      claim: () => Promise.resolve(),
      matchAll: () => Promise.resolve(clients),
      openWindow: (url: string) => {
        opened.push(url);
        return Promise.resolve();
      },
    },
  };

  const fetchSpy = (url: string, init?: RequestInit) => {
    fetches.push({ url, init });
    return fetchImpl(url, init);
  };

  let pushKeys: string | undefined;
  const cache = {
    match: () => Promise.resolve(pushKeys === undefined ? undefined : new Response(pushKeys)),
  };

  // eslint-disable-next-line no-new-func
  new Function('self', 'caches', 'fetch', 'btoa', 'URL', 'Uint8Array', SOURCE)(
    self,
    { open: () => Promise.resolve(cache) },
    fetchSpy,
    (s: string) => Buffer.from(s, 'binary').toString('base64'),
    URL,
    Uint8Array,
  );

  return {
    shown,
    fetches,
    opened,
    navigated,
    clients,
    get focused() {
      return state.focused;
    },
    setFetch: (impl) => {
      fetchImpl = impl;
    },
    keepPushKeys: (text) => {
      pushKeys = text;
    },
    fire: async (type, event) => {
      const fn = listeners.get(type);
      if (!fn) {
        throw new Error(`the worker never registered a "${type}" listener`);
      }
      const withWaitUntil = {
        ...event,
        waitUntil: (p: Promise<unknown>) => {
          pending = p;
        },
      };
      fn(withWaitUntil);
      await pending;
      pending = Promise.resolve();
    },
  };
}

export function payload(over: Record<string, unknown> = {}) {
  return {
    id: 'n1',
    title: 'Ready to watch',
    body: 'Dune is now in your library.',
    link: '/movies/ab12',
    imageUrl: 'https://img.example/p.jpg',
    actions: [{ id: 'watch', label: 'Watch', kind: 'link', href: '/movies/ab12' }],
    ...over,
  };
}

export const pushEvent = (data: unknown) => ({ data: { json: () => data } });

export function shownAt(sw: Harness, n = 0): Shown {
  const found = sw.shown[n];
  if (!found) {
    throw new Error(`the worker showed ${sw.shown.length} notifications, wanted #${n}`);
  }
  return found;
}

export function fetchAt(sw: Harness, n = 0): { url: string; init?: RequestInit } {
  const found = sw.fetches[n];
  if (!found) {
    throw new Error(`the worker made ${sw.fetches.length} requests, wanted #${n}`);
  }
  return found;
}
