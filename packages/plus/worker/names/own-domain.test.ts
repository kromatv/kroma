import { afterEach, describe, expect, it, vi } from 'vitest';
import { domainIn, leadsTo } from './own-domain';
import { dns } from './test-support';

const DOMAIN = 'films.example.ch';
const HOST = 'max.relay.test';

const label = (length: number) => 'a'.repeat(length);
const longest = `${[label(61), label(60), label(60), label(58)].join('.')}.example.ch`;

afterEach(() => vi.unstubAllGlobals());

function resolver(answer: () => Promise<Response>) {
  const asked = vi.fn((_input: string, _init: RequestInit) => answer());
  vi.stubGlobal('fetch', asked);
  return asked;
}

describe('the domain somebody typed', () => {
  it.each([
    ['films.example.ch', DOMAIN],
    ['Films.Example.CH.', DOMAIN],
    ['https://films.example.ch/browse?x=1', DOMAIN],
    ['films.example.ch/', DOMAIN],
    ['a.b.c.example.co.uk', 'a.b.c.example.co.uk'],
    ['vidéos.exemple.ch', 'xn--vidos-dsa.exemple.ch'],
    [`${label(63)}.example.ch`, `${label(63)}.example.ch`],
    [longest, longest],
  ])('is read out of %s', (typed, domain) => {
    expect(domainIn(typed)).toBe(domain);
  });

  it.each([
    '',
    'films',
    'example.ch',
    '192.0.2.7',
    '[2001:db8::1]',
    'films .example.ch',
    'my_films.example.ch',
    '-films.example.ch',
    'films-.example.ch',
    'films..example.ch',
    `${label(64)}.example.ch`,
    `a${longest}`,
  ])('is none in "%s"', (typed) => {
    expect(domainIn(typed)).toBeNull();
  });
});

describe('a CNAME record', () => {
  it('leads to the host it names, and to no other', async () => {
    const { asked } = dns({ [DOMAIN]: 'Max.Relay.Test' });

    expect(await leadsTo(DOMAIN, HOST)).toBe(true);
    expect(await leadsTo(DOMAIN, 'lea.relay.test')).toBe(false);
    expect(asked[0]).toBe(`https://cloudflare-dns.com/dns-query?name=${DOMAIN}&type=A`);
  });

  it('may go through another one', async () => {
    const led = [
      { type: 5, data: 'home.example.ch.' },
      { type: 5, data: `${HOST}.` },
      { type: 1, data: '192.0.2.7' },
    ];
    resolver(async () => Response.json({ Status: 0, Answer: led }));

    expect(await leadsTo(DOMAIN, HOST)).toBe(true);
  });

  it('is not made up by a record of another kind', async () => {
    const text = [{ type: 16, data: HOST }];
    resolver(async () => Response.json({ Status: 0, Answer: text }));

    expect(await leadsTo(DOMAIN, HOST)).toBe(false);
  });

  it('is missing from a domain that has none, or that does not exist', async () => {
    dns({ [DOMAIN]: 0 });

    expect(await leadsTo(DOMAIN, HOST)).toBe(false);
    expect(await leadsTo('nowhere.example.ch', HOST)).toBe(false);
  });

  it('is not known while DNS fails', async () => {
    dns({ [DOMAIN]: 2 });
    const failing = await leadsTo(DOMAIN, HOST);
    resolver(async () => new Response('not JSON', { status: 502 }));
    const broken = await leadsTo(DOMAIN, HOST);
    resolver(async () => {
      throw new TypeError('fetch failed');
    });

    expect([failing, broken, await leadsTo(DOMAIN, HOST)]).toEqual([null, null, null]);
  });

  it('is asked for in the form the resolver answers in', async () => {
    const asked = resolver(async () => Response.json({ Status: 3 }));

    await leadsTo(DOMAIN, HOST);

    expect(asked.mock.calls[0]?.[1].headers).toEqual({ accept: 'application/dns-json' });
  });
});
