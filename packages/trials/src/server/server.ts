import { type ChildProcess, spawn } from 'node:child_process';
import { mkdirSync, openSync, rmSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { until } from '../viewers/patience';

const READY_MS = 60_000;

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

function ended(child: ChildProcess): Promise<void> {
  return new Promise((resolve) => {
    if (child.exitCode !== null) {
      resolve();
      return;
    }
    child.once('exit', () => resolve());
  });
}

/** A server the trials start, stop and start again on the same data, not started yet. Its log is
 * `server.log` in its data. */
export class TrialServer {
  readonly url: string;
  readonly port: number;
  /** Starts the released version on data of its own, has `goAround` go around in it, then starts the
   * version under trial on those data. Absent without a released version. */
  readonly update?: (goAround: () => Promise<void>) => Promise<void>;
  private here: ServerPlace;
  private running: ChildProcess | undefined;

  constructor(private readonly place: ServerPlace) {
    const { released, port } = place;
    this.url = `http://127.0.0.1:${port}`;
    this.port = port;
    this.here = place;
    process.once('exit', () => this.running?.kill());
    if (released !== undefined) {
      this.update = (goAround) => this.updateFrom(released, goAround);
    }
  }

  async start(): Promise<void> {
    const { data, program } = this.here;
    mkdirSync(data, { recursive: true });
    const log = openSync(join(data, 'server.log'), 'a');
    this.running = spawn(join(program, 'bin', 'kroma-server'), [], {
      env: environment(this.here),
      stdio: ['ignore', log, log],
    });
    const isUp = async () => (await answers(this.url)) || undefined;
    await until(`an answer of the server at ${this.url}`, READY_MS, isUp);
  }

  async stop(): Promise<void> {
    const child = this.running;
    this.running = undefined;
    child?.kill('SIGTERM');
    await (child && ended(child));
  }

  private async updateFrom(released: string, goAround: () => Promise<void>): Promise<void> {
    const data = `${this.place.data}-updated`;
    rmSync(data, { recursive: true, force: true });
    await this.stop();
    this.here = { ...this.place, program: released, data };
    await this.start();
    await goAround();
    await this.stop();
    this.here = { ...this.place, data };
    await this.start();
  }
}
