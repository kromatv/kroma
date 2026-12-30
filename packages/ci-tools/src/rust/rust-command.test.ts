import { existsSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main } from './rust';

const { shell, repo } = await vi.hoisted(() => import('../shell-and-repo.fixture'));

vi.mock('bun', () => ({ $: shell.$ }));
vi.mock('../root', () => ({ root: repo.path }));

const REPORT = 'server/lcov.info';
const DENIED = '-D clippy::disallowed_methods -D clippy::disallowed_types';

const logged = () => vi.mocked(console.log).mock.calls.flat().join('\n');

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.stubEnv('GITHUB_STEP_SUMMARY', '');
  repo.write({ 'server/Cargo.toml': '' });
});

afterEach(() => {
  shell.reset();
  repo.empty();
});

describe('bun run ci rust', () => {
  it('refuses a verb it does not know', async () => {
    await expect(main(['fmt'])).rejects.toThrow('usage: bun run ci rust <clippy|test>');
    await expect(main([])).rejects.toThrow('usage: bun run ci rust');
  });

  it('lints the whole server, with no debug info', async () => {
    await main(['clippy']);

    expect(shell.calls).toMatchObject([
      {
        cwd: repo.at('server'),
        command: `cargo clippy --workspace --all-targets -- ${DENIED}`,
        env: { CARGO_PROFILE_DEV_DEBUG: '0' },
      },
    ]);
  });

  it('fails when cargo does', async () => {
    shell.reply = () => ({ exitCode: 101 });

    await expect(main(['clippy'])).rejects.toThrow('cargo clippy failed');
  });
});

describe('bun run ci rust test', () => {
  it('measures the tests and says how many files the report covers', async () => {
    shell.reply = () => {
      repo.write({ [REPORT]: 'SF:a.rs\nend_of_record\nSF:b.rs\nend_of_record' });
      return {};
    };

    await main(['test']);

    expect(shell.commands()).toEqual([
      `cargo llvm-cov --workspace --ignore-filename-regex /tests/ --lcov --output-path ${repo.at(REPORT)}`,
    ]);
    expect(logged()).toContain('lcov: 2 files');
  });

  it('counts no file when the run left no report', async () => {
    await main(['test']);

    expect(logged()).toContain('lcov: 0 files');
  });

  it('takes one side of the tests', async () => {
    await main(['test', '--part', 'host']);

    expect(shell.commands()[0]).toContain('llvm-cov -p kroma-module-supervisor -p');
  });

  it('refuses a part it does not know before it runs anything', async () => {
    const run = main(['test', '--part', 'half']);

    await expect(run).rejects.toThrow("--part is one of core, media, host, not 'half'");
    expect(shell.calls).toEqual([]);
  });

  it('drops the report of an earlier run when the tests fail', async () => {
    repo.write({ [REPORT]: 'SF:old' });
    shell.reply = () => ({ exitCode: 1 });

    await expect(main(['test'])).rejects.toThrow('cargo llvm-cov failed');
    expect(existsSync(repo.at(REPORT))).toBe(false);
  });
});
