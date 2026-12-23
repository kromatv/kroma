import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../index';
import { hostOf } from '../names/host';
import { askName, dns, holder, type Holder, ZONE } from '../names/test-support';
import { d1Ledger } from '../operator/ledger';
import { DAY, party } from '../test-support';
import { PAGE_MARK } from './look';

const HEALTH = { status: 'ok', instanceId: 'de5d7d5c', version: '0.1.41', items: 10 };
const DOMAIN = 'films.example.ch';
const REASON = expect.stringContaining('Something other than KROMA answered');

const health = (body: unknown = HEALTH) => Response.json(body);
const page = (title = PAGE_MARK) => new Response(`<!doctype html><html><head>${title}</head>`);
const status = (code: number) => new Response(null, { status: code });
const unreachable = () => {
  throw new TypeError('fetch failed');
};

interface Site {
  health: () => Response;
  page: () => Response;
}

const KROMA: Site = { health, page };
const OFF: Site = { health: unreachable, page: unreachable };
const BLOG: Site = { health: () => status(404), page: () => page('<title>My blog</title>') };

function internet(sites: Record<string, Site>) {
  const asked: { url: string; init: RequestInit }[] = [];
  const others = globalThis.fetch;
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const { host, pathname } = new URL(url);
    const site = sites[host];
    if (!site) {
      return others(url, init);
    }
    asked.push({ url, init });
    return pathname === '/api/health' ? site.health() : site.page();
  });
  return asked;
}

async function published(): Promise<Holder> {
  const held = await holder();
  await askName(held.plus, held.server);
  return held;
}

async function nights({ plus }: Holder, count: number) {
  for (let night = 0; night < count; night += 1) {
    vi.setSystemTime(Date.now() + DAY * 1000);
    // oxlint-disable-next-line no-await-in-loop
    await worker.scheduled({}, plus.env);
  }
}

const licenceOf = async ({ plus, server }: Holder) =>
  (await (await plus.ask(server, { act: 'pass' })).json()).licence;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the daily look from outside', () => {
  it('opens the server as any visitor would, and leaves a KROMA alone', async () => {
    const held = await published();
    const asked = internet({ [held.host]: KROMA });

    await nights(held, 3);

    expect(asked.slice(0, 2).map(({ url, init }) => [url, init.headers])).toEqual([
      [`https://${held.host}/api/health`, { accept: 'application/json' }],
      [`https://${held.host}/`, { accept: 'text/html' }],
    ]);
    expect((await licenceOf(held)).standing.state).toBe('active');
    expect(held.plus.letters).toEqual([]);
  });

  it.each<[string, Site]>([
    ['another site', BLOG],
    ['another page in front of a KROMA', { ...KROMA, page: BLOG.page }],
    ['a page for everything', { health: BLOG.page, page: () => status(302) }],
    ['another program', { health: () => health({ status: 'ok' }), page: () => status(401) }],
  ])('stops the relay after two days of %s, and says why', async (_, site) => {
    const held = await published();
    internet({ [held.host]: site });

    await nights(held, 1);
    expect((await licenceOf(held)).standing.state).toBe('active');
    await nights(held, 1);

    expect((await licenceOf(held)).standing).toEqual({ state: 'blocked', reason: REASON });
    expect(held.plus.letters).toEqual([
      expect.objectContaining({
        to: 'support@kroma.tv',
        subject: `Relay stopped for ${held.id}`,
        text: expect.stringContaining(`https://${held.host}`),
      }),
    ]);
    expect(held.plus.letters[0]?.text).toContain('https://plus.kroma.tv/operator');
  });

  it.each<[string, Site]>([
    ['a KROMA', KROMA],
    ['nothing', OFF],
  ])('stops it for another site at the domain, with %s at the host', async (_, site) => {
    const held = await published();
    dns({ [DOMAIN]: held.host });
    await held.plus.ask(held.server, { act: 'domain', domain: DOMAIN });
    internet({ [held.host]: site, [DOMAIN]: BLOG });

    await nights(held, 2);

    expect((await licenceOf(held)).standing).toEqual({ state: 'blocked', reason: REASON });
    expect(held.plus.letters[0]?.text).toContain(`https://${DOMAIN} `);
  });

  it('leaves a KROMA alone at both, and one whose domain does not answer', async () => {
    const held = await published();
    dns({ [DOMAIN]: held.host });
    await held.plus.ask(held.server, { act: 'domain', domain: DOMAIN });
    const asked = internet({ [held.host]: BLOG, [DOMAIN]: BLOG });
    await nights(held, 1);
    internet({ [held.host]: OFF, [DOMAIN]: KROMA });
    await nights(held, 1);
    internet({ [held.host]: BLOG, [DOMAIN]: OFF });

    await nights(held, 1);

    expect(asked).toHaveLength(4);
    expect((await licenceOf(held)).standing.state).toBe('active');
  });

  it('takes a domain away that leads elsewhere, without a look at it', async () => {
    const held = await published();
    dns({ [DOMAIN]: held.host });
    await held.plus.ask(held.server, { act: 'domain', domain: DOMAIN });
    const asked = internet({ [held.host]: KROMA, [DOMAIN]: BLOG });
    dns({ [DOMAIN]: 2 });
    await nights(held, 1);
    const unknown = (await licenceOf(held)).domain;
    dns({ [DOMAIN]: 'blog.example.ch' });

    await nights(held, 1);

    expect(unknown).toBe(DOMAIN);
    expect(asked.filter(({ url }) => url.includes(DOMAIN))).toEqual([]);
    expect(await licenceOf(held)).toMatchObject({ domain: null, standing: { state: 'active' } });
  });

  it('counts a server that is off, or that fails, as nothing', async () => {
    const held = await published();
    const sites = { [held.host]: OFF };
    internet(sites);
    await nights(held, 2);
    internet({ [held.host]: { health: () => status(503), page: () => status(500) } });

    await nights(held, 2);

    expect((await licenceOf(held)).standing.state).toBe('active');
  });

  it('still counts two days that a server was off in between', async () => {
    const held = await published();
    internet({ [held.host]: BLOG });
    await nights(held, 1);
    internet({ [held.host]: OFF });
    await nights(held, 1);
    internet({ [held.host]: BLOG });

    await nights(held, 1);

    expect((await licenceOf(held)).standing.state).toBe('blocked');
  });

  it('forgets one bad day once KROMA answers again', async () => {
    const held = await published();
    const days = [BLOG, KROMA, BLOG];

    for (const site of days) {
      internet({ [held.host]: site });
      // oxlint-disable-next-line no-await-in-loop
      await nights(held, 1);
    }

    expect((await licenceOf(held)).standing.state).toBe('active');
  });

  it.each<[string, Site]>([
    ['another site', BLOG],
    ['nothing', OFF],
  ])('looks once a day, however often its run starts, at %s', async (_, site) => {
    const held = await published();
    const asked = internet({ [held.host]: site });

    await nights(held, 1);
    await worker.scheduled({}, held.plus.env);

    expect(asked).toHaveLength(2);
    expect((await licenceOf(held)).standing.state).toBe('active');
  });

  it('takes two more days once somebody let the licence go again', async () => {
    const held = await published();
    internet({ [held.host]: BLOG });
    await nights(held, 2);
    await d1Ledger(held.plus.db).hold(held.id, null);

    await nights(held, 1);
    expect((await licenceOf(held)).standing.state).toBe('active');
    await nights(held, 1);

    expect((await licenceOf(held)).standing.state).toBe('blocked');
  });

  it('starts again when the licence goes to another server', async () => {
    const held = await published();
    internet({ [held.host]: BLOG });
    await nights(held, 1);
    const released = await (await held.plus.ask(held.server, { act: 'release' })).json();
    const server = await party();
    const asked = internet({ [await hostOf(server.publicKey, ZONE)]: BLOG });
    await held.plus.ask(server, { act: 'activate', key: released.key });
    await askName(held.plus, server);

    await nights(held, 1);

    expect(asked).toHaveLength(2);
    expect((await licenceOf({ ...held, server })).standing.state).toBe('active');
  });

  it('reads only the start of an endless answer', async () => {
    const held = await published();
    const pulls = vi.fn((controller: ReadableStreamDefaultController) =>
      controller.enqueue(new Uint8Array(16 * 1024).fill(97)),
    );
    internet({
      [held.host]: { ...KROMA, page: () => new Response(new ReadableStream({ pull: pulls })) },
    });

    await nights(held, 1);

    expect(pulls.mock.calls.length).toBeLessThan(6);
  });

  it('knows the page this version of KROMA gives', () => {
    const root = new URL('../../../../clients/web/src/routes/__root.tsx', import.meta.url);

    expect(readFileSync(root, 'utf8')).toContain("{ title: 'KROMA' }");
  });
});
