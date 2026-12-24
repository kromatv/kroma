import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildAt, buildHere, weigh } from './builds';

const execFile = vi.hoisted(() => vi.fn());

vi.mock('node:child_process', () => ({ execFile }));
vi.mock('node:fs', async (original) => ({
  ...(await original<typeof import('node:fs')>()),
  cpSync: vi.fn(),
  existsSync: vi.fn(),
}));

const SHA = '2a49c760a7';

let ran: string[];

beforeEach(() => {
  ran = [];
  execFile.mockImplementation((...call) => {
    const [command, args, , done] = call;
    ran.push([command, ...args].join(' '));
    done(null, { stdout: args[0] === 'rev-parse' ? `${SHA}\n` : '' });
  });
});

afterEach(() => vi.clearAllMocks());

describe('buildHere', () => {
  it('builds the page over the files as they are', async () => {
    const build = await buildHere();

    expect(build.name).toBe('the working tree');
    expect(build.dir).toMatch(/apps\/kit\/dist\/bench$/);
    expect(ran).toEqual(['bun x vite build --config vite.bench.config.ts']);
  });
});

describe('buildAt', () => {
  it('checks the ref out apart, with its own dependencies and this bench', async () => {
    vi.mocked(existsSync).mockReturnValue(false);

    const build = await buildAt('main');

    expect(build.name).toBe(`main (${SHA})`);
    expect(build.dir).toContain(`kroma-kit-bench/${SHA}/apps/kit/dist/bench`);
    expect(ran).toEqual([
      'git rev-parse --short=10 main^{commit}',
      expect.stringMatching(
        /^git worktree add --force --detach .*kroma-kit-bench\/2a49c760a7 2a49c760a7$/,
      ),
      'bun install --frozen-lockfile',
      'bun x vite build --config vite.bench.config.ts',
    ]);
    expect(vi.mocked(cpSync).mock.calls.map(([, to]) => String(to).split(`${SHA}/`)[1])).toEqual([
      'apps/kit/bench.html',
      'apps/kit/vite.bench.config.ts',
      'apps/kit/src/bench',
    ]);
  });

  it('keeps a checkout for the next time', async () => {
    vi.mocked(existsSync).mockReturnValue(true);

    const build = await buildAt(SHA);

    expect(build.name).toBe(SHA);
    expect(ran).not.toContain('bun install --frozen-lockfile');
  });
});

describe('weigh', () => {
  it('adds up the scripts and the stylesheets', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kroma-weigh-'));
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'assets/a.js'), 'let a;');
    writeFileSync(join(dir, 'assets/b.js'), 'let b;');
    writeFileSync(join(dir, 'assets/a.css'), 'p{}');
    writeFileSync(join(dir, 'assets/a.woff2'), 'font');

    const weight = weigh({ name: 'here', dir });

    rmSync(dir, { recursive: true });
    expect(weight).toEqual({ js: 12, jsGzip: 2 * gzipSync('let a;').length, css: 3 });
  });

  it('knows nothing of an app that is already installed', () => {
    expect(weigh({ name: 'the installed app', dir: null })).toBeNull();
  });
});
