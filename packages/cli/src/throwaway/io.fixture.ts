import type { SpawnOptions } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import type { Exits, Io } from './io';

export const SERVER_BINARY = '/target/debug/kroma-server';

export class FakeChild extends EventEmitter {
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
  readonly signals: NodeJS.Signals[] = [];

  kill(signal: NodeJS.Signals = 'SIGTERM'): boolean {
    this.signals.push(signal);
    this.end(null);
    return true;
  }

  end(code: number | null): void {
    if (!this.stdout.writableEnded) {
      this.stdout.end();
    }
    setImmediate(() => this.emit('exit', code));
  }
}

export class FakeExits implements Exits {
  readonly signals = new Map<NodeJS.Signals, () => void>();
  readonly atExit: (() => void)[] = [];
  readonly codes: number[] = [];

  once(event: NodeJS.Signals, listener: () => void): this {
    this.signals.set(event, listener);
    return this;
  }

  on(_event: 'exit', listener: () => void): this {
    this.atExit.push(listener);
    return this;
  }

  exit(code: number): void {
    this.codes.push(code);
  }
}

export interface Spawn {
  command: string;
  args: readonly string[];
  options: SpawnOptions;
  child: FakeChild;
}

export interface Request {
  route: string;
  authorization: string | null;
  body: string;
}

type Program = (child: FakeChild, args: readonly string[]) => void;

export interface World {
  listening?: boolean;
  onPath?: readonly string[];
  routes?: Record<string, () => Response>;
  programs?: Record<string, Program>;
}

const ROUTES: Record<string, () => Response> = {
  'GET /api/health': () => Response.json({ status: 'ok' }),
  'POST /api/auth/register': () => Response.json({ token: 'owner-token', accessToken: 'jwt' }),
  'POST /api/admin/setup/end': () => Response.json({}),
};

const cargo: Program = (child) => {
  const artifact = { reason: 'compiler-artifact', target: { name: 'kroma-server' } };
  child.stdout.write(`${JSON.stringify({ ...artifact, executable: SERVER_BINARY })}\n`);
  child.end(0);
};

const docker: Program = (child, args) => {
  if (args[0] !== 'run') {
    child.end(0);
  }
};

/** An `Io` whose programs, network and clock are the test's. */
export function fakeIo(world: World = {}) {
  const spawned: Spawn[] = [];
  const requests: Request[] = [];
  const exits = new FakeExits();
  let clock = 0;
  const io: Io = {
    spawn: fakeSpawn({ cargo, docker, ...world.programs }, spawned),
    fetch: fakeFetch({ ...ROUTES, ...world.routes }, requests),
    listening: async () => world.listening ?? false,
    onPath: (command) => (world.onPath ?? []).includes(command),
    now: () => clock,
    sleep: async (ms) => {
      await new Promise(setImmediate);
      clock += ms;
    },
    exits,
  };
  return { io, spawned, requests, exits };
}

function fakeSpawn(programs: Record<string, Program>, spawned: Spawn[]): Io['spawn'] {
  return (command, args, options) => {
    const child = new FakeChild();
    spawned.push({ command, args, options, child });
    setImmediate(() => programs[command]?.(child, args));
    return child;
  };
}

function fakeFetch(routes: Record<string, () => Response>, requests: Request[]): Io['fetch'] {
  return async (url, init) => {
    const route = `${init?.method ?? 'GET'} ${new URL(url).pathname}`;
    const authorization = new Headers(init?.headers).get('authorization');
    requests.push({ route, authorization, body: typeof init?.body === 'string' ? init.body : '' });
    return routes[route]?.() ?? new Response('not found', { status: 404 });
  };
}
