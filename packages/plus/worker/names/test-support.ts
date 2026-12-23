import { onTestFinished, vi } from 'vitest';
import { z } from 'zod';
import { HOST, type Party, party, RELAY_IP, type Service, service } from '../test-support';
import { hostOf } from './host';

export const ZONE = 'relay.test';
export const ZONE_ID = 'a-zone-id';
export const ZONE_TOKEN = 'a-zone-token';
export const ACCOUNT = 'https://acme-v02.api.letsencrypt.org/acme/acct/1234567890';

const Posted = z.object({ type: z.string(), name: z.string() }).loose();
const Batch = z.object({ deletes: z.array(z.object({ id: z.string() })), posts: z.array(Posted) });

function heldInMemory() {
  const records = new Map<string, z.infer<typeof Posted>>();
  let last = 0;
  return {
    of: (host: string) => [...records.values()].filter(({ name }) => name === host),
    idsOf: (host: string | null) =>
      [...records]
        .filter(([, { name }]) => name === host)
        .map(([id, { content }]) => ({ id, content })),
    keep: (host: string, left: number) => {
      const ids = [...records.keys()].filter((id) => records.get(id)?.name === host);
      ids.slice(left).forEach((id) => records.delete(id));
    },
    change: (body: unknown) => {
      const { deletes, posts } = Batch.parse(JSON.parse(String(body)));
      deletes.forEach(({ id }) => records.delete(id));
      posts.forEach((record) => records.set(`record-${++last}`, record));
      return null;
    },
  };
}

/** Cloudflare's API over a zone held in memory. */
export interface Cloudflare {
  /** The records of `host`, without their ids. */
  of: (host: string) => Record<string, unknown>[];
  /** Takes away records of `host` until `left` of them remain, as a person would by hand. */
  keep: (host: string, left: number) => void;
  /** Every call made, as its method and its path. */
  calls: string[];
  /** What every call is answered with. */
  status: number;
}

/** Stands in for Cloudflare's API until the test ends, and has `plus` write in its zone. */
export function cloudflare(plus: Service): Cloudflare {
  Object.assign(plus.env, { RELAY_ZONE_ID: ZONE_ID, RELAY_ZONE_TOKEN: ZONE_TOKEN });
  const zone = heldInMemory();
  const fake: Cloudflare = { ...zone, calls: [], status: 200 };
  const answer = (input: string, init: RequestInit) => {
    const { pathname, searchParams } = new URL(input);
    fake.calls.push(`${init.method} ${pathname}`);
    const isAllowed = new Headers(init.headers).get('authorization') === `Bearer ${ZONE_TOKEN}`;
    if (fake.status !== 200 || !isAllowed) {
      return new Response(null, { status: isAllowed ? fake.status : 403 });
    }
    const result = pathname.endsWith('/batch')
      ? zone.change(init.body)
      : zone.idsOf(searchParams.get('name.exact'));
    return Response.json({ success: true, result });
  };
  vi.stubGlobal('fetch', (input: string, init: RequestInit) =>
    Promise.resolve(answer(input, init)),
  );
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  return fake;
}

/** What the resolver says of a domain: where its CNAME leads, or the status of an answer without
 *  one. */
export type Said = string | number;

/** Stands in for the resolver until the test ends, over what else the test answers. A domain that
 *  is not in `said` does not exist. */
export function dns(said: Record<string, Said>): { asked: string[] } {
  const others = globalThis.fetch;
  const asked: string[] = [];
  const answer = (domain: string) => {
    const found = said[domain] ?? 3;
    const led = [
      { name: domain, type: 5, data: `${found}.` },
      { name: `${found}.`, type: 1, data: RELAY_IP },
    ];
    return typeof found === 'number' ? { Status: found } : { Status: 0, Answer: led };
  };
  vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
    const { host, searchParams } = new URL(input);
    if (host !== 'cloudflare-dns.com') {
      return others(input, init);
    }
    asked.push(input);
    return Response.json(answer(searchParams.get('name') ?? ''));
  });
  return { asked };
}

/** Signs a request for the server's name and sends it. */
export async function askName(
  plus: Service,
  server: Party,
  said: Record<string, unknown> = {},
): Promise<Response> {
  const ts = Math.floor(Date.now() / 1000);
  const payload = JSON.stringify({ to: HOST, ts, account: ACCOUNT, ...said });
  const signature = await server.sign('name', payload);
  return plus.post('/v1/name', { server: server.publicKey, payload, signature });
}

/** A server with a licence, and the zone its name goes in. */
export interface Holder {
  plus: Service;
  zone: Cloudflare;
  server: Party;
  host: string;
  key: string;
  id: string;
}

/** Gives a new server a licence, over a zone that is empty. */
export async function holder(paidUntil?: number): Promise<Holder> {
  const plus = await service();
  const zone = cloudflare(plus);
  const server = await party();
  const { key, id } = await plus.grant('plus-home', paidUntil);
  await plus.ask(server, { act: 'activate', key });
  return { plus, zone, server, host: await hostOf(server.publicKey, ZONE), key, id };
}

/** What the zone says of `host` once `account` may have it certified. */
export function recordsFor(host: string, account: string, ip = RELAY_IP) {
  const value = `letsencrypt.org; accounturi=${account}; validationmethods=tls-alpn-01`;
  return [
    { type: 'A', name: host, content: ip, ttl: 300, proxied: false },
    { type: 'CAA', name: host, data: { flags: 0, tag: 'issue', value }, ttl: 300 },
  ];
}
