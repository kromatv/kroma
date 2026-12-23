import { z } from 'zod';

const API = 'https://api.hetzner.cloud/v1';
const TIMEOUT_MS = 20_000;
const LABEL = { 'made-by': 'kroma-plus' };
const TYPE = 'cpx02';
const IMAGE = 'ubuntu-24.04';
const PLACES = ['nbg1', 'fsn1', 'hel1'];
/** What a machine may cost a month before tax. A dearer one is not made. */
const MOST_EUR = 6.5;

const Machine = z.object({
  id: z.number().int(),
  name: z.string(),
  public_net: z.object({ ipv4: z.object({ ip: z.ipv4() }) }),
});

/** A machine this service made. */
export interface Machine {
  id: number;
  name: string;
  ip: string;
}

const Machines = z.object({ servers: z.array(Machine) });
const Made = z.object({ server: Machine });

const Types = z.object({
  server_types: z.array(
    z.object({
      prices: z.array(
        z.object({ location: z.string(), price_monthly: z.object({ net: z.coerce.number() }) }),
      ),
      locations: z.array(z.object({ name: z.string(), available: z.boolean() })),
    }),
  ),
});

const Refusal = z.object({ error: z.object({ code: z.string() }) });

/** Hetzner said no, and `message` is its word for why. */
export class Refused extends Error {}

export interface Hetzner {
  /** Every machine this service made, and no other of the account. */
  machines: () => Promise<Machine[]>;
  /** Makes a machine that runs `script` as root on its first start. */
  make: (name: string, script: string) => Promise<Machine>;
  /** Gives a machine back, and its address with it. */
  giveBack: (id: number) => Promise<void>;
}

type Call = (method: string, path: string, body?: unknown) => Promise<unknown>;

const machineOf = ({ id, name, public_net: net }: z.infer<typeof Machine>): Machine => ({
  id,
  name,
  ip: net.ipv4.ip,
});

const callerWith =
  (token: string): Call =>
  async (method, path, body) => {
    const response = await fetch(`${API}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const said: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const { data } = Refusal.safeParse(said);
      throw new Refused(data?.error.code ?? `status ${response.status}`);
    }
    return said;
  };

async function placesWith(call: Call): Promise<string[]> {
  const [type] = Types.parse(await call('GET', `/server_types?name=${TYPE}`)).server_types;
  return PLACES.filter(
    (place) =>
      type?.locations.some(({ name, available }) => available && name === place) &&
      type.prices.some(
        ({ location, price_monthly: price }) => location === place && price.net <= MOST_EUR,
      ),
  );
}

/** Asks for the machine in each place, until one has it. */
async function madeIn(call: Call, places: readonly string[], machine: object): Promise<Machine> {
  const [location, ...others] = places;
  if (!location) {
    throw new Refused(`no ${TYPE} for ${MOST_EUR} EUR`);
  }
  try {
    return machineOf(Made.parse(await call('POST', '/servers', { ...machine, location })).server);
  } catch (error) {
    if (error instanceof Refused && others.length > 0) {
      return madeIn(call, others, machine);
    }
    throw error;
  }
}

/** Hetzner's cloud, through its API. `token` reads and writes in one project, which holds the
 *  relays and nothing else. */
export function hetznerWith(token: string): Hetzner {
  const call = callerWith(token);
  return {
    async machines() {
      const label = Object.entries(LABEL).map((pair) => pair.join('='));
      const query = new URLSearchParams({ label_selector: label.join(), per_page: '50' });
      return Machines.parse(await call('GET', `/servers?${query}`)).servers.map(machineOf);
    },
    make: async (name, script) =>
      madeIn(call, await placesWith(call), {
        name,
        server_type: TYPE,
        image: IMAGE,
        user_data: script,
        labels: LABEL,
        public_net: { enable_ipv4: true, enable_ipv6: false },
      }),
    async giveBack(id) {
      await call('DELETE', `/servers/${id}`);
    },
  };
}
