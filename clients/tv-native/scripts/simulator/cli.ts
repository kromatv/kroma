#!/usr/bin/env bun
// Runs the TV app on a simulated Samsung or LG TV, signed in:
//   bun run simulate:tizen, bun run simulate:webos

import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type SignIn, simulatorFlags } from './flags';
import { storedSession } from './stored-session';

const APP = join(import.meta.dirname, '..', '..');

const { platform, signIn, instance, run } = simulatorFlags(
  process.argv.slice(2),
  process.env.KROMA_PASSWORD,
);

function simulator(...args: readonly string[]): number {
  const command = ['x', 'rn-tv', platform, 'simulator', ...args];
  return spawnSync(process.execPath, command, { cwd: APP, stdio: 'inherit' }).status ?? 1;
}

async function pushSession(account: SignIn): Promise<number> {
  const directory = mkdtempSync(join(tmpdir(), 'kroma-simulator-'));
  try {
    const file = join(directory, 'session.json');
    writeFileSync(file, await storedSession(account), { mode: 0o600 });
    return simulator('push', file, 'kroma/kroma-session.json', ...instance);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

const pushed = signIn === null ? 0 : await pushSession(signIn);
process.exitCode = pushed === 0 ? simulator('run', ...run) : pushed;
