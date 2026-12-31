import { type ChildProcess, spawn } from 'node:child_process';
import { mkdirSync, openSync, rmSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { setTimeout } from 'node:timers/promises';

const READY_MS = 60_000;
const ASK_EVERY_MS = 250;

/** Where a trial server lives and what it serves. */
export interface ServerPlace {
  /** The unpacked server package: `bin/kroma-server`, `web` and, when it brings one, `ffmpeg/bin`. */
  readonly program: string;
  /** The same, of the released version. */
  readonly released?: string;
  readonly media: string;
  readonly data: string;
  readonly port: number;
}

/** A server the trials start, stop and start again on the same data. */
export interface TrialServer {
  readonly url: string;
  readonly port: number;
  readonly start: () => Promise<void>;
  readonly stop: () => Promise<void>;
  /** Starts the released version on data of its own, has `useIt` go around in it, then starts the
   * version under trial on those data. Absent without a released version. */
  readonly update?: (useIt: () => Promise<void>) => Promise<void>;
}

function environment({ program, media, data, port }: ServerPlace): NodeJS.ProcessEnv {
  const folders = [join(media, 'Films'), join(media, 'Series')];
  return {
    ...process.env,
    PATH: [join(program, 'ffmpeg', 'bin'), process.env.PATH].join(delimiter),
    KROMA_PORT: String(port),
    KROMA_HTTPS: '0',
    KROMA_DATA_DIR: data,
    KROMA_WEB_DIR: join(program, 'web'),
    KROMA_MEDIA_DIRS: folders.join(':'),
    KROMA_DEMO_MEDIA: '0',
    KROMA_TMDB_ENRICH: '0',
    RUST_LOG: 'info',
  };
}

async function answers(url: string): Promise<boolean> {
  try {
    return (await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(2000) })).ok;
  } catch {
    return false;
  }
}

async function untilItAnswers(url: string): Promise<void> {
  const deadline = Date.now() + READY_MS;
  while (Date.now() < deadline) {
    if (await answers(url)) {
      return;
    }
    await setTimeout(ASK_EVERY_MS);
  }
  throw new Error(`the server at ${url} did not answer within ${READY_MS / 1000} seconds`);
}

function ended(child: ChildProcess): Promise<void> {
  return new Promise((resolve) => {
    if (child.exitCode !== null) {
      resolve();
      return;
    }
    child.once('exit', () => resolve());
  });
}

/** A server of the package at `place.program`, not started yet. Its log is `server.log` in its data. */
export function trialServer(place: ServerPlace): TrialServer {
  const url = `http://127.0.0.1:${place.port}`;
  let here = place;
  let running: ChildProcess | null = null;
  process.once('exit', () => running?.kill());
  const start = async () => {
    mkdirSync(here.data, { recursive: true });
    const log = openSync(join(here.data, 'server.log'), 'a');
    const program = join(here.program, 'bin', 'kroma-server');
    running = spawn(program, [], { env: environment(here), stdio: ['ignore', log, log] });
    await untilItAnswers(url);
  };
  const stop = async () => {
    const child = running;
    running = null;
    if (child !== null) {
      child.kill('SIGTERM');
      await ended(child);
    }
  };
  const update = async (released: string, useIt: () => Promise<void>) => {
    const data = `${place.data}-updated`;
    rmSync(data, { recursive: true, force: true });
    await stop();
    here = { ...place, program: released, data };
    await start();
    await useIt();
    await stop();
    here = { ...place, data };
    await start();
  };
  const { released } = place;
  return {
    url,
    port: place.port,
    start,
    stop,
    update: released === undefined ? undefined : (useIt) => update(released, useIt),
  };
}
