#!/usr/bin/env bun
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { LINEUP } from './apps/lineup';
import { CHECKS } from './checks/checks';
import { tryAll } from './checks/try-all';
import { packagesIn, unpackServer, unpackSpk } from './packages/packages';
import { makeLibrary, TITLES } from './server/library';
import { signInOwner, untilLibraryIsRead } from './server/owner';
import { TrialServer } from './server/server';

const CLOSING_MS = 30_000;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    packages: { type: 'string', default: 'packages' },
    released: { type: 'string', default: 'released' },
    library: { type: 'string', default: 'library' },
    out: { type: 'string', default: 'trials' },
    port: { type: 'string', default: '4040' },
    only: { type: 'string' },
  },
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => process.exit(1));
}

const [name = ''] = positionals;
const app = LINEUP.get(name);
if (app === undefined) {
  process.stderr.write(`Which app? One of: ${[...LINEUP.keys()].join(', ')}\n`);
  process.exit(2);
}

const library = resolve(values.library);
if (!existsSync(library)) {
  makeLibrary(library);
}

const packages = packagesIn(resolve(values.packages), resolve(values.released));
const folder = resolve(values.out, name);
const data = join(folder, 'server');
rmSync(folder, { recursive: true, force: true });
const olderSpk = packages.released('kroma-synology-spk');
const server = new TrialServer({
  program: unpackServer(packages),
  released: olderSpk === undefined ? undefined : unpackSpk(olderSpk),
  media: library,
  data,
  port: Number(values.port),
});
await server.start();
const owner = await signInOwner(server.url);
await untilLibraryIsRead(owner, TITLES);

const only = values.only?.split(',');
const viewer = app(packages, { server, owner });
const checks = CHECKS.filter((check) => check.suits?.(viewer) ?? true).filter(
  ({ id, needed }) => only === undefined || needed || only.includes(id),
);
const outcomes = await tryAll({ viewer, folder }, checks);
await Promise.race([viewer.app.close().then(() => server.stop()), setTimeout(CLOSING_MS)]);
process.exit(outcomes.every(({ passed }) => passed) ? 0 : 1);
