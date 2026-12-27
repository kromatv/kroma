import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(
  new URL('../../../clients/synology/spk/scripts/start-stop-status', import.meta.url),
);

const NEW = 200;
const BEFORE = 100;

function put(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function installed(servers: Record<string, string>, note: { starts?: number } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'kroma-service-'));
  const releases = join(root, 'var/releases');
  for (const [folder, server] of Object.entries(servers)) {
    const file = join(releases, folder, 'bin/kroma-server');
    put(file, `#!/bin/sh\necho ${folder} >> "${root}/starts"\n${server}\n`);
    chmodSync(file, 0o755);
  }
  put(join(root, 'INFO'), 'version="0.1.40-50"\n');
  const left = { build: NEW, previous: BEFORE, schema: 70, database: 70, starts: 0, ...note };
  put(join(releases, '.on-trial.json'), JSON.stringify(left));
  const script = join(root, 'service');
  put(script, readFileSync(SCRIPT, 'utf8').replaceAll('/var/packages/${PKG}', root));
  return { root, releases, script };
}

function startsOf({ root, script }: ReturnType<typeof installed>): string[] {
  const serve = readFileSync(script, 'utf8').replace(/^case "\$1" in[\s\S]*$/m, 'serve');
  writeFileSync(script, serve);
  spawnSync('sh', [script], { timeout: 10_000 });
  return readFileSync(join(root, 'starts'), 'utf8').trim().split('\n');
}

describe('the service script', () => {
  it('goes back to the build before when the new one does not run on the device', () => {
    const service = installed({ [NEW]: 'exit 127', '.previous': 'exit 0' });

    const starts = startsOf(service);

    expect(starts).toEqual(['200', '200', '200', '.previous']);
    expect(existsSync(join(service.releases, '.on-trial.json'))).toBe(false);
    expect(JSON.parse(readFileSync(join(service.releases, '.gave-back.json'), 'utf8'))).toEqual({
      build: NEW,
      reason: null,
    });
  });

  it('starts a new build that crashed twice once more, for it to give its place back', () => {
    const service = installed({
      [NEW]: `cd "$(dirname "$0")/../.."; echo >> crashes; [ "$(wc -l < crashes)" -gt 2 ] || kill -SEGV $$
        rm .on-trial.json; mv .previous 100; mv 200 .refused; exit 75`,
      '.previous': 'exit 0',
    });

    expect(startsOf(service)).toEqual(['200', '200', '200', '.previous']);
  });

  it('leaves the files alone when the new build may have changed the database', () => {
    const service = installed({ [NEW]: 'exit 1', '.previous': 'exit 0' }, { starts: 1 });

    expect(startsOf(service)).toEqual(['200', '200', '200']);
    expect(existsSync(join(service.releases, '.previous'))).toBe(true);
  });

  it('stops with a server that is not on trial', () => {
    const service = installed({ [NEW]: 'rm "$(dirname "$0")/../../.on-trial.json"; exit 1' });

    expect(startsOf(service)).toEqual(['200']);
  });

  it('is a script any POSIX shell reads', () => {
    expect(() => execFileSync('sh', ['-n', SCRIPT])).not.toThrow();
  });
});
