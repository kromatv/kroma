import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from './build-server';
import { demoMediaVolume, shareDemoMedia } from './demo-media';
import type { Launch } from './find-server';
import type { Io } from './io';
import { stopOnExit, type Stoppable } from './stop-on-exit';
import { exitOf, watchProcess, type Watched } from './watch-process';

const READY_TIMEOUT_MS = 90_000;
const POLL_MS = 250;
const PROBE_TIMEOUT_MS = 2_000;
const STOP_GRACE_MS = 5_000;
const IMAGE_PORT = 4040;
const WEB_BUILD = 'clients/web/dist/client';

/** A loopback address a throwaway server listens on. */
export interface Address {
  url: string;
  host: string;
  port: number;
}

export interface Throwaway extends Stoppable {
  url: string;
  repo: string | null;
  echo: Watched['echo'];
}

/** Starts a server with an empty data directory on `address`, stopped and
 *  wiped when this process ends; resolves once it answers `/api/health`. Its
 *  log stays off the terminal until `echo`. */
export async function startThrowaway(launch: Launch, address: Address, io: Io): Promise<Throwaway> {
  if (launch.kind === 'docker') {
    return startContainer(launch.image, address, io);
  }
  if (launch.kind === 'source') {
    const path = await buildServer(launch.repo, io);
    return startBinary({ kind: 'binary', path, repo: launch.repo }, address, io);
  }
  return startBinary(launch, address, io);
}

function startBinary(
  binary: Extract<Launch, { kind: 'binary' }>,
  address: Address,
  io: Io,
): Promise<Throwaway> {
  const data = mkdtempSync(join(tmpdir(), 'kroma-dev-'));
  console.log(`starting ${binary.path}, its data in ${data}`);
  shareDemoMedia(data);
  const env = serverEnv(address, data, binary.repo);
  const child = watchProcess(io.spawn(binary.path, [], { env, stdio: ['ignore', 'pipe', 'pipe'] }));
  const removeData = () => rmSync(data, { recursive: true, force: true });
  const server: Throwaway = {
    url: address.url,
    repo: binary.repo,
    echo: (shows) => child.echo(shows),
    stop: async () => {
      await terminate(child, io);
      removeData();
    },
    stopNow: () => {
      child.kill('SIGKILL');
      removeData();
    },
  };
  return ready(server, child, io);
}

function serverEnv(address: Address, data: string, repo: string | null): NodeJS.ProcessEnv {
  const inherited = Object.entries(process.env).filter(([key]) => !key.startsWith('KROMA_'));
  return {
    ...Object.fromEntries(inherited),
    KROMA_HOST: address.host,
    KROMA_PORT: String(address.port),
    KROMA_DATA_DIR: data,
    KROMA_PUBLIC_IP_URL: '',
    KROMA_WEB_DIR: repo ? join(repo, WEB_BUILD) : '',
  };
}

async function startContainer(image: string, address: Address, io: Io): Promise<Throwaway> {
  console.log(`pulling ${image}`);
  if ((await exitOf(io.spawn('docker', ['pull', image], { stdio: 'inherit' }))) !== 0) {
    throw new Error(`docker pull ${image} failed`);
  }
  const name = `kroma-dev-${randomBytes(4).toString('hex')}`;
  const args = dockerRun(image, name, address);
  const child = watchProcess(io.spawn('docker', args, { stdio: ['ignore', 'pipe', 'pipe'] }));
  const stop = ['stop', name];
  const server: Throwaway = {
    url: address.url,
    repo: null,
    echo: (shows) => child.echo(shows),
    stop: async () => {
      await exitOf(io.spawn('docker', stop, { stdio: 'ignore' }));
    },
    stopNow: () => {
      io.spawn('docker', stop, { stdio: 'ignore', detached: true });
    },
  };
  return ready(server, child, io);
}

function dockerRun(image: string, name: string, address: Address): string[] {
  const host = address.host.includes(':') ? `[${address.host}]` : address.host;
  const publish = `${host}:${address.port}:${IMAGE_PORT}`;
  return [
    'run',
    '--rm',
    '--name',
    name,
    '--publish',
    publish,
    '--env',
    'KROMA_PUBLIC_IP_URL=',
    ...demoMediaVolume(),
    image,
  ];
}

async function ready(server: Throwaway, child: Watched, io: Io): Promise<Throwaway> {
  stopOnExit(server, io.exits);
  const health = `${server.url}/api/health`;
  try {
    await untilAnswering({ health, child, io, deadline: io.now() + READY_TIMEOUT_MS });
  } catch (error) {
    await server.stop();
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${reason}; its last lines:\n${child.tail()}`, { cause: error });
  }
  return server;
}

interface Wait {
  health: string;
  child: Watched;
  io: Io;
  deadline: number;
}

async function untilAnswering(wait: Wait): Promise<void> {
  if (wait.child.hasEnded()) {
    throw new Error('the server stopped before it answered');
  }
  if (await answers(wait.health, wait.io)) {
    return;
  }
  if (wait.io.now() > wait.deadline) {
    throw new Error(`the server did not answer within ${READY_TIMEOUT_MS / 1000}s`);
  }
  await wait.io.sleep(POLL_MS);
  return untilAnswering(wait);
}

function answers(url: string, io: Io): Promise<boolean> {
  const probe = io.fetch(url, { signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
  return probe.then(
    (res) => res.ok,
    () => false,
  );
}

async function terminate(child: Watched, io: Io): Promise<void> {
  child.kill('SIGTERM');
  await Promise.race([child.ended, io.sleep(STOP_GRACE_MS)]);
  child.kill('SIGKILL');
}
