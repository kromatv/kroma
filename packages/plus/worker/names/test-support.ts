import { onTestFinished, vi } from 'vitest';
import { z } from 'zod';
import { type Party, type Service, HOST } from '../test-support';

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
      [...records].filter(([, { name }]) => name === host).map(([id]) => ({ id })),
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
