import { vi } from 'vitest';
import type { Machine } from './hetzner';

const PLACES = ['nbg1', 'fsn1', 'hel1'];

interface Asked {
  name: string;
  location: string;
  user_data: string;
  [setting: string]: unknown;
}

/** Hetzner as a test sees it: what it rents out, what it was asked to make, and how it answers. */
export interface FakeHetzner {
  machines: Machine[];
  asked: Asked[];
  /** What a machine costs a month before tax. */
  price: string;
  /** The places that say no, and with which word. */
  refusals: Record<string, string>;
  tokens: Set<string | null>;
}

interface Sent {
  method: string;
  headers: Record<string, string>;
  body: string;
}

const answer = (body: unknown, status = 200) => Response.json(body, { status });

const shown = ({ id, name, ip }: Machine) => ({ id, name, public_net: { ipv4: { ip } } });

const types = ({ price }: FakeHetzner) => ({
  server_types: [
    {
      prices: PLACES.map((location) => ({ location, price_monthly: { net: price } })),
      locations: PLACES.map((name) => ({ name, available: true })),
    },
  ],
});

function made(hetzner: FakeHetzner, asked: Asked): Response {
  hetzner.asked.push(asked);
  const code = hetzner.refusals[asked.location];
  if (code) {
    return answer({ error: { code, message: 'no' } }, 412);
  }
  const id = hetzner.asked.length;
  const machine = { id, name: asked.name, ip: `203.0.113.${id}` };
  hetzner.machines.push(machine);
  return answer({ server: shown(machine), root_password: 'not kept' }, 201);
}

function answered(hetzner: FakeHetzner, { pathname, searchParams }: URL, init: Sent): Response {
  hetzner.tokens.add(new Headers(init.headers).get('authorization'));
  if (init.method === 'DELETE') {
    hetzner.machines = hetzner.machines.filter(({ id }) => pathname !== `/v1/servers/${id}`);
    return answer({ action: {} });
  }
  if (init.method === 'POST') {
    return made(hetzner, JSON.parse(init.body));
  }
  if (pathname === '/v1/server_types') {
    return answer(types(hetzner));
  }
  const isOurs = searchParams.get('label_selector') === 'made-by=kroma-plus';
  return answer({ servers: isOurs ? hetzner.machines.map(shown) : [] });
}

/** Answers for Hetzner until the test ends. */
export function hetznerAnswers(): FakeHetzner {
  const hetzner: FakeHetzner = {
    machines: [],
    asked: [],
    price: '6.4900000000',
    refusals: {},
    tokens: new Set(),
  };
  vi.stubGlobal('fetch', (address: string, init: Sent) =>
    Promise.resolve(answered(hetzner, new URL(address), init)),
  );
  return hetzner;
}
