import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { build } from 'vite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bootScript } from './boot-script';

const text = (kilobytes: number) => `export default '${'x'.repeat(kilobytes * 1000)}';`;

const FILES = {
  'packages/ui/kit.js': text(20),
  'node_modules/@flags/icons/FR.js': text(20),
  'node_modules/@flags/icons/CH.js': text(20),
  'node_modules/react/node_modules/scheduler/index.js': text(10),
  'node_modules/hls.js/hls.js': text(90),
  'src/shared.js': text(5),
  'src/main.js': [
    "import kit from '../packages/ui/kit.js';",
    "import fr from '../node_modules/@flags/icons/FR.js';",
    "import ch from '../node_modules/@flags/icons/CH.js';",
    "import scheduler from '../node_modules/react/node_modules/scheduler/index.js';",
    "import shared from './shared.js';",
    "globalThis.boot = [kit, fr, ch, scheduler, shared, () => import('./player.js')];",
  ].join('\n'),
  'src/player.js':
    "import shared from './shared.js'; import hls from '../node_modules/hls.js/hls.js'; globalThis.player = [shared, hls];",
};

let root = '';

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'kroma-boot-'));
  for (const [name, source] of Object.entries(FILES)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), source);
  }
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const bundled = (kilobytes: number, { ssr = false } = {}) =>
  build({
    configFile: false,
    logLevel: 'silent',
    root,
    plugins: [bootScript({ kilobytes })],
    build: { ssr, write: false, rolldownOptions: { input: join(root, 'src/main.js') } },
  });

describe('bootScript', () => {
  it('lets a build pass whose first screen waits for no more than the limit', async () => {
    await expect(bundled(78)).resolves.toBeDefined();
  });

  it('fails a heavier one, and names what weighs the most in it', async () => {
    const failed = await bundled(74).then(String, String);

    expect(failed).toContain(
      'The client loads 77 kB of script before its first screen, over the 74 kB that `bootScript` allows.',
    );
    expect(failed.match(/^ +\d+ kB {2}.+$/gm)?.map((line) => line.trim())).toEqual([
      '40 kB  @flags/icons',
      '20 kB  packages/ui',
      '10 kB  scheduler',
      '9 kB  the client itself',
    ]);
  });

  it('asks nothing of a server build', async () => {
    await expect(bundled(1, { ssr: true })).resolves.toBeDefined();
  });
});
