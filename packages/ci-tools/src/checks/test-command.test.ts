import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main } from './test';

const { shell, repo } = await vi.hoisted(() => import('../shell-and-repo.fixture'));

vi.mock('bun', () => ({ $: shell.$ }));
vi.mock('../root', () => ({ root: repo.path }));
vi.mock('../affected/tree', async () => {
  const { treeOf } = await import('../affected/tree.fixture');
  const sources = { 'home.test.ts': "import './home';\n", 'home.ts': '', 'away.test.ts': '' };
  return { trackedTree: () => treeOf(sources) };
});

const VITEST = repo.at('node_modules/.bin/vitest');
const REPORTS = repo.at('.vitest-reports');
const COVERAGE =
  '--coverage --fsModuleCache=false --coverage.reporter=lcov --coverage.reporter=text-summary';
const CODEGEN = 'bun run test:codegen';

const logged = () => vi.mocked(console.log).mock.calls.flat().join('\n');

/** Answers git as if `file` was all that changed. */
const changing = (file: string) => {
  shell.reply = ({ command }) => (command.startsWith('git diff') ? { stdout: `${file}\n` } : {});
};

const summaryOf = (command: string) =>
  command.includes('--merge-reports')
    ? { stdout: 'noise\nStatements   : 91%\nBranches : 80%\nLines : 92%\n' }
    : {};

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.stubEnv('GITHUB_STEP_SUMMARY', '');
});

afterEach(() => {
  shell.reset();
  repo.empty();
});

describe('bun run ci test', () => {
  it('generates what the suite imports, then runs it whole', async () => {
    await main([]);

    expect(shell.commands()).toEqual([CODEGEN, `${VITEST} run`]);
    expect(shell.calls.map((call) => call.cwd)).toEqual([repo.path, repo.path]);
  });

  it('measures one shard over every project and leaves its blob', async () => {
    await main(['--shard', '2/4']);

    expect(shell.commands()[1]).toBe(
      [
        `${VITEST} run --reporter=default --reporter=blob`,
        `--outputFile.blob=${REPORTS}/blob-2-4.json --shard=2/4`,
        `${COVERAGE} --testTimeout=15000`,
      ].join(' '),
    );
  });

  it('runs only the tests what changed since a commit can affect', async () => {
    changing('home.ts');

    await main(['--shard', '1/1', '--since', 'HEAD^1']);

    expect(shell.commands()[0]).toBe('git diff --name-only --no-renames HEAD^1...HEAD');
    expect(shell.commands().at(-1)).toMatch(/--testTimeout=15000 home\.test\.ts$/);
  });

  it('reads the lock before it counts as a change to every test', async () => {
    const lock = '+++ b/bun.lock\n+        "@kromatv/ui": "workspace:*",\n';
    shell.reply = ({ command }) => {
      if (command.startsWith('git diff --unified')) {
        return { stdout: lock };
      }
      return command.startsWith('git diff') ? { stdout: 'bun.lock\nhome.ts\n' } : {};
    };

    await main(['--since', 'HEAD^1']);

    expect(shell.commands()).toContain('git diff --unified=0 --merge-base HEAD^1 -- bun.lock');
    expect(shell.commands().at(-1)).toBe(`${VITEST} run home.test.ts`);
  });

  it('runs them all when the change touches how they run', async () => {
    changing('bun.lock');

    await main(['--since', 'origin/main']);

    expect(shell.commands().at(-1)).toBe(`${VITEST} run`);
  });

  it('refuses a shard it cannot read before it runs anything', async () => {
    await expect(main(['--shard', 'two'])).rejects.toThrow('shard must be <index>/<total>');
    expect(shell.calls).toEqual([]);
  });

  it('fails when the suite does', async () => {
    shell.reply = (call) => ({ exitCode: call.command.includes('vitest') ? 1 : 0 });

    await expect(main([])).rejects.toThrow('exit code 1');
  });
});

describe('bun run ci test --merge', () => {
  it('merges the newest attempt of each shard and sums the coverage up', async () => {
    repo.write({
      '.vitest-attempts/vitest-blob-1-attempt-1/blob-1-2.json': 'old',
      '.vitest-attempts/vitest-blob-1-attempt-2/blob-1-2.json': 'new',
      '.vitest-attempts/vitest-blob-2-attempt-1/blob-2-2.json': 'only',
      'coverage/lcov.info': 'SF:a\nDA:1,1\nSF:b\n',
    });
    shell.reply = (call) => summaryOf(call.command);

    await main(['--merge', '--expect', '2']);

    expect(repo.read('.vitest-reports/blob-1-2.json')).toBe('new');
    expect(repo.read('.vitest-reports/blob-2-2.json')).toBe('only');
    expect(shell.commands()).toEqual([
      CODEGEN,
      `${VITEST} run --merge-reports=${REPORTS} ${COVERAGE}`,
    ]);
    expect(logged()).toBe(
      '### Unit tests\n\n```\nStatements   : 91%\nBranches : 80%\nLines : 92%\n```\n\nlcov: 2 files',
    );
  });

  it('takes the report of a single machine, which is downloaded without its folder', async () => {
    repo.write({ '.vitest-attempts/blob-1-1.json': 'only', 'coverage/lcov.info': 'SF:a\n' });

    await main(['--merge', '--expect', '1']);

    expect(repo.read('.vitest-reports/blob-1-1.json')).toBe('only');
    expect(logged()).toContain('lcov: 1 files');
  });

  it('names every shard that left no report', async () => {
    repo.write({ '.vitest-reports/blob-2-3.json': '' });

    await expect(main(['--merge', '--expect', '3'])).rejects.toThrow(
      'missing shard report(s): blob-1-3.json, blob-3-3.json',
    );
    expect(shell.calls).toEqual([]);
  });

  it('merges what is there when it is told no number', async () => {
    repo.write({ 'coverage/lcov.info': '' });

    await main(['--merge']);

    expect(logged()).toContain('lcov: 0 files');
  });

  it('fails when vitest cannot merge', async () => {
    shell.reply = (call) => ({ exitCode: call.command.includes('--merge-reports') ? 3 : 0 });

    await expect(main(['--merge'])).rejects.toThrow('vitest --merge-reports exited 3');
  });

  it('fails when the merge wrote no coverage', async () => {
    await expect(main(['--merge'])).rejects.toThrow(
      `merge wrote no ${repo.at('coverage/lcov.info')}`,
    );
  });
});
