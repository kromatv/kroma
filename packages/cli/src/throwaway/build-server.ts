import { join } from 'node:path';
import { createInterface } from 'node:readline';
import type { Readable } from 'node:stream';
import { z } from 'zod';
import type { Io } from './io';
import { exitOf } from './watch-process';

const CARGO_ARGS = ['build', '-p', 'kroma-server', '--message-format=json-render-diagnostics'];

const Artifact = z.object({
  reason: z.literal('compiler-artifact'),
  target: z.object({ name: z.literal('kroma-server') }),
  executable: z.string(),
});

/** `cargo build -p kroma-server` in the repository's `server/`, with cargo's
 *  progress on the terminal; resolves with the binary cargo reports, wherever
 *  `CARGO_TARGET_DIR` puts it. */
export async function buildServer(repo: string, io: Io): Promise<string> {
  console.log('building kroma-server from source; the first build takes a few minutes');
  const cargo = io.spawn('cargo', CARGO_ARGS, {
    cwd: join(repo, 'server'),
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const exit = exitOf(cargo);
  const binary = await executableFrom(cargo.stdout);
  if ((await exit) !== 0 || !binary) {
    throw new Error('cargo build -p kroma-server failed; its errors are above');
  }
  return binary;
}

async function executableFrom(stdout: Readable | null): Promise<string | null> {
  let found: string | null = null;
  if (!stdout) {
    return found;
  }
  for await (const line of createInterface({ input: stdout })) {
    found = executableIn(line) ?? found;
  }
  return found;
}

function executableIn(line: string): string | null {
  try {
    const artifact = Artifact.safeParse(JSON.parse(line));
    return artifact.success ? artifact.data.executable : null;
  } catch {
    return null;
  }
}
