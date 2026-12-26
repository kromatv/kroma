import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { vi } from 'vitest';
import { put } from './module-files.fixture';

export interface ProgramReply {
  stdout?: string;
  stderr?: string;
  exitCode?: number;
}

const SCRIPT = String.raw`#!/bin/sh
here=$(dirname "$0")
printf '%s\n' "$(pwd -P)" "$CARGO_TARGET_DIR" "$@" > "$here/ran"
cat "$here/stdout"
cat "$here/stderr" >&2
exit "$(cat "$here/exit")"
`;

/** Puts a program called `name` under `dir` first on `PATH` that prints `reply`
 *  and exits with its code. The function returned reads what the last run was
 *  given: its working directory, `CARGO_TARGET_DIR`, then each argument;
 *  nothing when it never ran. */
export function fakeProgram(dir: string, name: string, reply: ProgramReply = {}): () => string[] {
  const bin = join(dir, `fake-${name}`);
  put(join(bin, 'stdout'), reply.stdout ?? '');
  writeFileSync(join(bin, 'stderr'), reply.stderr ?? '');
  writeFileSync(join(bin, 'exit'), String(reply.exitCode ?? 0));
  writeFileSync(join(bin, name), SCRIPT, { mode: 0o755 });
  vi.stubEnv('PATH', `${bin}${delimiter}${process.env.PATH ?? ''}`);
  const ran = join(bin, 'ran');
  return () => (existsSync(ran) ? readFileSync(ran, 'utf8').trimEnd().split('\n') : []);
}
