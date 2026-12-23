import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main } from './test';

const { shell, repo } = await vi.hoisted(async () => {
  const { FakeShell } = await import('../shell.fixture');
  const { TempRoot } = await import('../temp-root.fixture');
  return { shell: new FakeShell(), repo: new TempRoot() };
});

vi.mock('bun', () => ({ $: shell.$ }));
vi.mock('../root', () => ({ root: repo.path }));

const VITEST = repo.at('node_modules/.bin/vitest');
const REPORTS = repo.at('.vitest-reports');
const COVERAGE = '--coverage --coverage.reporter=lcov --coverage.reporter=text-summary';
const CODEGEN = 'bun run test:codegen';

const logged = () => vi.mocked(console.log).mock.calls.flat().join('\n');

const summaryOf = (command: string) =>
  command.includes('--merge-reports')
    ? { stdout: 'noise\nStatements   : 91%\nBranches : 80%\nLines : 92%\n' }
    : {};

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.stubEnv('GITHUB_STEP_SUMMARY', '');
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  shell.reset();
  repo.empty();
});

describe('bun run ci test', () => {
  it('generates what the suite imports, then runs it whole', async () => {
    await main([]);

    expect(shell.commands()).toEqual([CODEGEN, `${VITEST} run`]);
    expect(shell.calls.map((call) => call.cwd)).toEqual([repo.path, repo.path]);
  });

  it('runs the audit project alone', async () => {
    await main(['--audit']);

    expect(shell.commands()).toEqual([CODEGEN, `${VITEST} run --project audit`]);
  });

  it('measures one shard over the two resolution projects and leaves its blob', async () => {
    await main(['--shard', '2/4']);

    expect(shell.commands()[1]).toBe(
      [
        `${VITEST} run --reporter=default --reporter=blob`,
        `--outputFile.blob=${REPORTS}/blob-2-4.json --shard=2/4`,
        `--project web* --project native* ${COVERAGE} --testTimeout=15000`,
      ].join(' '),
    );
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
