import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { perfUi } from './command';
import { measure } from './measure';
import type { BuildResult } from './result';

vi.mock('./measure', () => ({ measure: vi.fn() }));

const dir = mkdtempSync(join(tmpdir(), 'kroma-perf-ui-'));

afterAll(() => rmSync(dir, { recursive: true }));

const result = (name: string): BuildResult => ({ name, weight: null, measured: [] });

beforeEach(() => {
  vi.mocked(measure)
    .mockReset()
    .mockResolvedValue([result('the working tree')]);
});

describe('perfUi', () => {
  it('measures the working tree five times on the three screens', async () => {
    const report = await perfUi([]);

    const [plan] = vi.mocked(measure).mock.calls[0] ?? [];
    expect(plan).toMatchObject({ ref: null, only: '', runs: 5 });
    expect(plan?.surfaces.map(({ name }) => name)).toEqual(['desktop', 'phone', 'tv']);
    expect(report).toBe('# Kit performance, the working tree\n');
  });

  it('sets a branch beside it', async () => {
    vi.mocked(measure).mockResolvedValue([result('main'), result('the working tree')]);

    const saved = join(dir, 'after.json');

    const report = await perfUi([
      '--against',
      'main',
      '--on',
      'tv',
      '--runs',
      '1',
      '--save',
      saved,
    ]);

    expect(vi.mocked(measure).mock.calls[0]?.[0]).toMatchObject({ ref: 'main', runs: 1 });
    expect(report).toContain('main to the working tree');
    expect(readFileSync(saved, 'utf8')).toContain('the working tree');
  });

  it('compares with measurements it saved, and keeps the report', async () => {
    const [before, out] = [join(dir, 'before.json'), join(dir, 'report.md')];
    vi.mocked(measure).mockResolvedValueOnce([result('the installed app')]);
    await perfUi(['--save', before]);

    const report = await perfUi(['--against', before, '--out', out]);

    expect(vi.mocked(measure).mock.calls[1]?.[0].ref).toBeNull();
    expect(report).toContain('the installed app to the working tree');
    expect(readFileSync(out, 'utf8')).toBe(report);
  });

  it('names the surfaces there are when one is not known', async () => {
    await expect(perfUi(['--on', 'watch'])).rejects.toThrow('desktop, phone, tv, browser, android');
  });

  it('explains itself', async () => {
    const help = await perfUi(['--help']);

    expect(help).toContain('--against');
    expect(help).toContain('android  the KROMA Kit app');
    expect(measure).not.toHaveBeenCalled();
  });
});
