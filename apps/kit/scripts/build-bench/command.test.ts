import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkoutAt, WORKING_TREE } from '../bench/builds';
import { perfBuild } from './command';
import { devLoop } from './dev-loop';
import { webBuild } from './web-build';

vi.mock('./dev-loop', () => ({ devLoop: vi.fn() }));
vi.mock('./web-build', () => ({ webBuild: vi.fn() }));
vi.mock('../bench/builds', async (original) => ({
  ...(await original<typeof import('../bench/builds')>()),
  checkoutAt: vi.fn(),
}));

const dir = mkdtempSync(join(tmpdir(), 'kroma-perf-build-'));

afterAll(() => rmSync(dir, { recursive: true }));

beforeEach(() => {
  vi.spyOn(console, 'error').mockReturnValue();
  vi.mocked(checkoutAt).mockResolvedValue({ name: 'main (2a49)', repo: '/main' });
  vi.mocked(devLoop).mockReset().mockResolvedValue({ first: 9000, again: 1000, saves: [] });
  vi.mocked(webBuild)
    .mockReset()
    .mockImplementation(async (repo) => ({
      build: repo === '/main' ? 20_000 : 10_000,
      jsGzip: 1024,
      css: 1024,
    }));
});

describe('perfBuild', () => {
  it('measures the working tree three times', async () => {
    const report = await perfBuild([]);

    expect(vi.mocked(webBuild).mock.calls.flat()).toEqual([
      WORKING_TREE.repo,
      WORKING_TREE.repo,
      WORKING_TREE.repo,
    ]);
    expect(vi.mocked(devLoop)).toHaveBeenCalledTimes(3);
    expect(report).toContain('| Production build | 10.00 s |');
  });

  it('alternates with a branch, and keeps the report', async () => {
    const out = join(dir, 'report.md');

    const report = await perfBuild(['--against', 'main', '--runs', '2', '--out', out]);

    expect(vi.mocked(webBuild).mock.calls.map(([repo]) => repo)).toEqual([
      '/main',
      WORKING_TREE.repo,
      '/main',
      WORKING_TREE.repo,
    ]);
    expect(report).toContain('main (2a49) to the working tree');
    expect(readFileSync(out, 'utf8')).toBe(report);
  });

  it('compares with measurements it saved', async () => {
    const before = join(dir, 'before.json');
    await perfBuild(['--runs', '1', '--save', before]);

    const report = await perfBuild(['--runs', '1', '--against', before]);

    expect(checkoutAt).not.toHaveBeenCalled();
    expect(report).toContain('| Production build | 10.00 s | 10.00 s | 0.0% |');
  });

  it('explains itself', async () => {
    expect(await perfBuild(['--help'])).toContain('--against');
    expect(webBuild).not.toHaveBeenCalled();
  });
});
