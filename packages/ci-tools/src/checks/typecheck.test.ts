import { globSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main } from './typecheck';

const { shell, repo } = await vi.hoisted(async () => {
  const { FakeShell } = await import('../shell.fixture');
  const { TempRoot } = await import('../temp-root.fixture');
  return { shell: new FakeShell(), repo: new TempRoot() };
});

vi.mock('bun', () => ({ $: shell.$ }));
vi.mock('../root', () => ({ root: repo.path }));

const logged = () => vi.mocked(console.log).mock.calls.flat();
const workspace = (name: string, script: string) =>
  JSON.stringify({ name, scripts: { [script]: 'tsc' } });

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.stubGlobal('Bun', {
    Glob: class {
      readonly pattern: string;
      constructor(pattern: string) {
        this.pattern = pattern;
      }
      scanSync({ cwd, onlyFiles }: { cwd: string; onlyFiles: boolean }) {
        return onlyFiles ? [] : globSync(this.pattern, { cwd });
      }
    },
  });
  repo.write({
    'package.json': '{"workspaces":["packages/*","apps/*"]}',
    'packages/zeta/package.json': workspace('@x/a', 'typecheck'),
    'packages/quiet/package.json': '{"name":"@x/quiet"}',
    'packages/README.md': '',
    'apps/site/package.json': workspace('@x/b', 'typecheck'),
    'apps/lint/package.json': workspace('@x/lint', 'lint'),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  shell.reset();
  repo.empty();
});

describe('bun run ci typecheck', () => {
  it('runs in every workspace that has the script, in name order', async () => {
    await main(['--jobs', '1']);

    expect(shell.calls.map((call) => [call.cwd, call.command])).toEqual([
      [repo.at('packages/zeta'), 'bun run typecheck'],
      [repo.at('apps/site'), 'bun run typecheck'],
    ]);
    expect(logged()[0]).toBe('typecheck: 2 workspace(s), 1 at a time');
  });

  it('runs another script when it is asked to', async () => {
    await main(['--script', 'lint']);

    expect(shell.calls.map((call) => call.cwd)).toEqual([repo.at('apps/lint')]);
  });

  it('prints what a failed workspace said, and fails naming it once the rest has run', async () => {
    shell.reply = (call) =>
      call.cwd?.endsWith('zeta')
        ? { exitCode: 2, stdout: 'out ', stderr: 'TS2322' }
        : { stdout: 'nothing to see' };

    await expect(main(['--jobs', '1'])).rejects.toThrow('typecheck failed in: @x/a');

    expect(logged().slice(1)).toEqual([
      expect.stringMatching(/^FAIL @x\/a \(\d+\.\ds\)$/),
      'out TS2322',
      expect.stringMatching(/^ok {3}@x\/b \(\d+\.\ds\)$/),
    ]);
  });

  it('never has more workspaces running than it was given jobs', async () => {
    const names = Array.from({ length: 5 }, (_, i) => `packages/p${i}/package.json`);
    repo.write(Object.fromEntries(names.map((file) => [file, workspace(file, 'busy')])));
    const started: number[] = [];
    shell.reply = () => {
      started.push(shell.calls.length);
      return {};
    };

    await main(['--script', 'busy', '--jobs', '2']);

    expect(started[0]).toBe(2);
    expect(shell.calls).toHaveLength(5);
  });

  it.each(['0', '-1', '1.5', 'many'])('refuses %s jobs', async (jobs) => {
    await expect(main([`--jobs=${jobs}`])).rejects.toThrow('--jobs must be a positive integer');
  });
});
