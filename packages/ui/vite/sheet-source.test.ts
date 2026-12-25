import { runnerImport } from 'vite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SheetSource } from './sheet-source';

vi.mock('vite', async (original) => ({
  ...(await original<typeof import('vite')>()),
  runnerImport: vi.fn(),
}));

const saved = (tokens: string) => ({
  module: { partCss: () => tokens, expandDirectives: () => tokens, namesNewStep: async () => true },
  dependencies: [],
});

afterEach(() => {
  vi.mocked(runnerImport).mockReset();
});

describe('the sheets of a dev server', () => {
  it('say what the token files say after a save', async () => {
    const source = new SheetSource();
    const again = source
      .part('tokens', 'swap')
      .replace(/--kroma-accent: [^;]+/, '--kroma-accent: #00ff00');
    vi.mocked(runnerImport).mockResolvedValue(saved(again));

    expect(await source.readAgain(1)).toBe(true);

    expect(source.part('tokens', 'swap')).toContain('--kroma-accent: #00ff00');
    expect(source.expand('@import "@kromatv/ui/css/tokens";', 'swap')).toBe(again);
    expect(await source.namesNewStep('a.tsx', () => '')).toBe(true);
  });

  it('are read once for a save, whichever environments ask', async () => {
    const source = new SheetSource();
    vi.mocked(runnerImport).mockResolvedValue(saved(''));

    await Promise.all([source.readAgain(1), source.readAgain(1)]);
    await source.readAgain(2);

    expect(runnerImport).toHaveBeenCalledTimes(2);
  });

  it('are not enough when a token came or went', async () => {
    const source = new SheetSource();
    vi.mocked(runnerImport).mockResolvedValue(saved('--kroma-brand-new: #fff;'));

    expect(await source.readAgain(1)).toBe(false);
  });
});
