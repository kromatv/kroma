import { type ChildProcess, spawn } from 'node:child_process';
import { mkdirSync, openSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { setTimeout } from 'node:timers/promises';

const READY_MS = 60_000;
const ASK_EVERY_MS = 250;

/** Where a trial server lives and what it serves. */
export interface ServerPlace {
  /** The unpacked server package: `bin/kroma-server`, `web` and, when it brings one, `ffmpeg/bin`. */
  readonly program: string;
  readonly media: string;
  readonly data: string;
  readonly port: number;
}

/** A server the trials start, stop and start again on the same data. */
export interface TrialServer {
  readonly url: string;
  readonly port: number;
  start(): Promise<void>;
  stop(): Promise<void>;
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
  let running: ChildProcess | null = null;
  process.once('exit', () => running?.kill());
  return {
    url,
    port: place.port,
    start: async () => {
      mkdirSync(place.data, { recursive: true });
      const log = openSync(join(place.data, 'server.log'), 'a');
      const program = join(place.program, 'bin', 'kroma-server');
      running = spawn(program, [], { env: environment(place), stdio: ['ignore', log, log] });
      await untilItAnswers(url);
    },
    stop: async () => {
      const child = running;
      running = null;
      if (child !== null) {
        child.kill('SIGTERM');
        await ended(child);
      }
    },
  };
}
