import { readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join } from 'node:path';
import { text } from 'node:stream/consumers';
import { z } from 'zod';
import { type BenchReport, benchReport } from '../../src/bench/report';

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
};

/** Isolated from every other origin, which is what gives a page on this
 *  computer a clock of five microseconds instead of a hundred. */
const ISOLATED = {
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-embedder-policy': 'require-corp',
};

const LONGEST_RUN_MS = 300_000;

const LARGEST_REPORT = 1_000_000;

const sentReport = z
  .string()
  .transform((body, context) => {
    try {
      return JSON.parse(body);
    } catch {
      context.addIssue('not JSON');
      return z.NEVER;
    }
  })
  .pipe(benchReport);

/** One measurement: a build, by its place in the list, and the components. */
export interface Ask {
  readonly build: number;
  readonly only: string;
}

interface Turn extends Ask {
  readonly settle: (report: BenchReport) => void;
}

/** Where a page finds the builds and leaves its reports. Whatever opens the
 *  start address is sent to the build being measured now, and back again once
 *  it has reported, so one open tab takes every turn. */
export class Stand {
  readonly #dirs: readonly string[];
  readonly #server: Server;
  #turn: Turn | null = null;
  #waiting: ServerResponse | null = null;

  constructor(dirs: readonly string[]) {
    this.#dirs = dirs;
    this.#server = createServer((request, response) => void this.#answer(request, response));
  }

  /** Starts listening, and returns the port. */
  open(): Promise<number> {
    return new Promise((resolve, reject) => {
      this.#server.once('error', reject).listen(0, () => {
        const address = this.#server.address();
        resolve(typeof address === 'object' && address ? address.port : 0);
      });
    });
  }

  close(): void {
    this.#server.close();
    this.#server.closeAllConnections();
  }

  /** Has the next page that asks measure `ask`, and waits for its report. */
  measure(ask: Ask): Promise<BenchReport> {
    return new Promise((resolve, reject) => {
      const late = setTimeout(() => {
        reject(new Error('no report came back within five minutes'));
      }, LONGEST_RUN_MS);
      const settle = (report: BenchReport) => {
        clearTimeout(late);
        resolve(report);
      };
      this.#turn = { ...ask, settle };
      this.#start();
    });
  }

  #start(): void {
    if (!this.#turn || !this.#waiting) {
      return;
    }
    const { build, only } = this.#turn;
    const location = `/${build}/bench.html?${new URLSearchParams({ only })}`;
    this.#waiting.writeHead(302, { location }).end();
    this.#waiting = null;
  }

  async #answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    if (pathname === '/') {
      this.#waiting = response;
      this.#start();
      return;
    }
    if (request.method === 'POST') {
      response.writeHead((await this.#take(request)) ? 204 : 400).end();
      return;
    }
    this.#send(pathname, response);
  }

  async #take(request: IncomingMessage): Promise<boolean> {
    const report =
      Number(request.headers['content-length']) < LARGEST_REPORT
        ? sentReport.safeParse(await text(request))
        : null;
    if (!report?.success) {
      return false;
    }
    this.#turn?.settle(report.data);
    this.#turn = null;
    return true;
  }

  #send(pathname: string, response: ServerResponse): void {
    const [, build, ...path] = pathname.split('/');
    const dir = this.#dirs[Number(build)];
    const file = dir && join(dir, ...path);
    if (!file || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
      response.writeHead(404).end();
      return;
    }
    const type = TYPES[extname(file)] ?? 'application/octet-stream';
    response.writeHead(200, { 'content-type': type, ...ISOLATED }).end(readFileSync(file));
  }
}
