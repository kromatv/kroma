import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Copy } from './copy';
import { Keeper } from './keeper';
import type { ContainerPort, CopyContainer, ObjectState } from './platform';

vi.mock('cloudflare:workers', () => ({
  WorkerEntrypoint: Object,
  DurableObject: class {
    constructor(
      protected ctx: unknown,
      protected env: unknown,
    ) {}
  },
}));

const MINUTE = 60_000;
const NOON = Date.parse('2026-12-31T12:00:00Z');
const SESSION = { accessToken: 'token', user: { id: 'u' } };
const COUNTERS = 'cpu 100 0 0 0 0 0 0\n eth0: 1 1 0 0 0 0 0 0 1000 1\n';

function storage() {
  const kept = new Map<string, unknown>();
  return {
    kept,
    get: async (key: string) => kept.get(key),
    put: async (key: string, value: unknown) => void kept.set(key, value),
    setAlarm: vi.fn<(time: number) => Promise<void>>(async () => {}),
    deleteAll: async () => kept.clear(),
  };
}

function machine(answer: ContainerPort['fetch']) {
  const container = {
    running: false,
    images: { server: 'image' },
    start: vi.fn<CopyContainer['start']>(() => {
      container.running = true;
    }),
    getTcpPort: () => ({ fetch: answer }),
    exec: vi.fn<CopyContainer['exec']>(async () => ({
      output: async () => ({ stdout: new TextEncoder().encode(COUNTERS).buffer, exitCode: 0 }),
    })),
    interceptOutboundHttp: vi.fn<CopyContainer['interceptOutboundHttp']>(async () => {}),
    interceptOutboundHttps: vi.fn<CopyContainer['interceptOutboundHttps']>(async () => {}),
    setInactivityTimeout: vi.fn<CopyContainer['setInactivityTimeout']>(async () => {}),
    destroy: vi.fn(async () => {
      container.running = false;
    }),
  };
  return container;
}

const server = vi.fn(async (request: Request | string) =>
  new Request(request).url.endsWith('/login') ? Response.json(SESSION) : new Response('the server'),
);

const LIMITS = { month: 1e6, day: 1e6, copies: 2, copiesEach: 2 };

const blockConcurrencyWhile = (work: () => Promise<void>) => work();

function demo(changes: Partial<typeof LIMITS> = {}) {
  const limits = { ...LIMITS, ...changes };
  const book = storage();
  const exports = { Catalogue: { fetch: async () => new Response('the modules') } };
  const shared = { exports, blockConcurrencyWhile };
  const shelf: ObjectState = { id: { toString: () => 'demo' }, storage: book, ...shared };
  const keeper = new Keeper(shelf, { LIMITS: limits });
  const place = storage();
  const container = machine(server);
  const state: ObjectState = { id: { toString: () => 'a' }, storage: place, container, ...shared };
  const env = { LEDGER: { getByName: () => keeper }, PUBLIC_URL: 'https://demo.example' };
  return { copy: new Copy(state, env), state, env, container, place, book };
}

const running = (book: ReturnType<typeof storage>) => book.kept.get('book');

beforeEach(() => {
  vi.useFakeTimers({ now: NOON });
  server.mockClear();
});

describe('Copy', () => {
  it('starts the server with no way out but the list of modules, and signs its visitor in', async () => {
    const { copy, container, place } = demo();

    expect(await copy.enter('home')).toEqual(SESSION);
    expect(container.start.mock.calls[0]?.[0]).toMatchObject({
      image: 'image',
      enableInternet: false,
      env: { KROMA_WEB_URL: 'https://demo.example' },
    });
    expect(container.interceptOutboundHttp.mock.calls).toEqual([
      ['modules.kroma.tv', expect.anything()],
    ]);
    expect(container.interceptOutboundHttps.mock.calls).toEqual([
      ['modules.kroma.tv', expect.anything()],
    ]);
    expect(place.setAlarm).toHaveBeenCalledExactlyOnceWith(NOON + MINUTE);
  });

  it('starts it once for a visitor who comes in twice at a time', async () => {
    const { copy, container } = demo();

    await Promise.all([copy.enter('home'), copy.enter('home')]);
    await copy.enter('home');

    expect(container.start).toHaveBeenCalledOnce();
  });

  it('keeps the server running when Cloudflare loads its keeper again', async () => {
    const { copy, state, env, container } = demo();
    await copy.enter('home');
    container.setInactivityTimeout.mockClear();

    const again = new Copy(state, env);

    expect(container.setInactivityTimeout).toHaveBeenCalledExactlyOnceWith(3 * MINUTE);
    expect(await again.stay()).toBe(true);
  });

  it('starts nothing when there is no room', async () => {
    const { copy, container } = demo({ copies: 0 });

    expect(await copy.enter('home')).toBeNull();
    expect(container.start).not.toHaveBeenCalled();
  });

  it('gives up on a server that never answers', async () => {
    const { copy, container } = demo();
    server.mockRejectedValue(new Error('not yet'));

    const entering = copy.enter('home');
    await vi.advanceTimersByTimeAsync(2 * MINUTE);

    expect(await entering).toBeNull();
    expect(container.destroy).toHaveBeenCalledOnce();
    server.mockReset();
    server.mockImplementation(async () => Response.json(SESSION));
  });

  it('hands the server a request as it came, and nothing once the demo is over', async () => {
    const { copy } = demo();
    await copy.enter('home');

    await copy.fetch(new Request('https://demo.example/api/movies?page=2'));
    await copy.end();
    const late = await copy.fetch(new Request('https://demo.example/api/movies'));

    const last = server.mock.lastCall?.[0] ?? '';
    expect(new Request(last).url).toBe('http://server/api/movies?page=2');
    expect(late.status).toBe(410);
  });

  it('counts what was used each minute, and stays while its visitor does', async () => {
    const { copy, container, place, book } = demo();
    await copy.enter('home');

    vi.setSystemTime(NOON + 4 * MINUTE);
    await copy.alarm();

    expect(place.setAlarm).toHaveBeenLastCalledWith(NOON + 5 * MINUTE);

    expect(container.destroy).not.toHaveBeenCalled();
    expect(running(book)).toMatchObject({
      spentToday: 388,
      running: { a: { from: 'home', heardAt: NOON + 4 * MINUTE } },
    });
  });

  it('is destroyed with all it holds after 15 minutes alone', async () => {
    const { copy, container, place, book } = demo();
    await copy.enter('home');

    vi.setSystemTime(NOON + 15 * MINUTE);
    await copy.alarm();

    expect(container.destroy).toHaveBeenCalledOnce();
    expect(place.kept.size).toBe(0);
    expect(running(book)).toMatchObject({ running: {} });
    expect(await copy.stay()).toBe(false);
  });

  it('counts the minute that a visitor cut short', async () => {
    const { copy, book } = demo();
    await copy.enter('home');

    vi.setSystemTime(NOON + 30_000);
    await copy.end();

    expect(running(book)).toMatchObject({ spentToday: 66, running: {} });
  });

  it('counts a minute once when its visitor leaves while it is counted', async () => {
    const { copy, container, place, book } = demo();
    await copy.enter('home');
    container.exec.mockImplementationOnce(async () => {
      await copy.end();
      throw new Error('the machine is gone');
    });

    vi.setSystemTime(NOON + 30_000);
    await copy.alarm();

    expect(running(book)).toMatchObject({ spentToday: 66, running: {} });
    expect(place.kept.size).toBe(0);
  });

  it('counts a machine that says nothing as one that worked all the time', async () => {
    const { copy, container, book } = demo();
    await copy.enter('home');
    container.exec.mockRejectedValue(new Error('no answer'));

    vi.setSystemTime(NOON + MINUTE);
    await copy.alarm();

    expect(container.destroy).not.toHaveBeenCalled();
    expect(running(book)).toMatchObject({ spentToday: 692 });
  });

  it('waits for a visitor who is still there', async () => {
    const { copy, container } = demo();
    await copy.enter('home');

    vi.setSystemTime(NOON + 14 * MINUTE);
    const isOpen = await copy.stay();
    vi.setSystemTime(NOON + 20 * MINUTE);
    await copy.alarm();

    expect(isOpen).toBe(true);
    expect(container.destroy).not.toHaveBeenCalled();
  });

  it('waits two minutes, no more, once the page is closed', async () => {
    const { copy, container } = demo();
    await copy.enter('home');
    await copy.closePage();

    vi.setSystemTime(NOON + 2 * MINUTE - 1);
    await copy.alarm();
    expect(container.destroy).not.toHaveBeenCalled();

    vi.setSystemTime(NOON + 2 * MINUTE);
    await copy.alarm();
    expect(container.destroy).toHaveBeenCalledOnce();
  });

  it('is destroyed when the money is gone', async () => {
    const { copy, container } = demo({ month: 50 });
    await copy.enter('home');

    vi.setSystemTime(NOON + MINUTE);
    await copy.alarm();

    expect(container.destroy).toHaveBeenCalledOnce();
  });

  it('does nothing without a machine', async () => {
    const { copy, state } = demo();
    Object.assign(state, { container: undefined });

    await expect(copy.fetch(new Request('https://demo.example/'))).rejects.toThrow('no container');
  });

  it('tidies up after a server that stopped by itself', async () => {
    const { copy, container, place } = demo();
    await copy.enter('home');
    container.running = false;

    await copy.alarm();

    expect(container.destroy).not.toHaveBeenCalled();
    expect(place.kept.size).toBe(0);
  });
});
