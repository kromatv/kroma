import { existsSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main } from './rust';

const { shell, repo } = await vi.hoisted(async () => {
  const { FakeShell } = await import('../shell.fixture');
  const { TempRoot } = await import('../temp-root.fixture');
  return { shell: new FakeShell(), repo: new TempRoot() };
});

vi.mock('bun', () => ({ $: shell.$ }));
vi.mock('../root', () => ({ root: repo.path }));

const DENIED = '-D clippy::disallowed_methods -D clippy::disallowed_types';

const logged = () => vi.mocked(console.log).mock.calls.flat().join('\n');

const writesReport = (command: string) => {
  const report = command.split('--output-path ')[1] ?? '';
  repo.write({ [report.slice(repo.path.length)]: `SF:${report}\nend_of_record` });
  return {};
};

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.stubEnv('GITHUB_STEP_SUMMARY', '');
  repo.write({
    'server/Cargo.toml': '',
    'modules/README.md': '',
    'modules/tv.plain/server/Cargo.toml': '[package]\nname = "plain"\n',
    'modules/tv.plain/module.json': '{}',
    'modules/tv.shipped/server/Cargo.toml':
      '[package.metadata.kmod]\nfeatures = ["local", "gpu"]\n',
    'modules/tv.themeless/module.json': '{}',
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  shell.reset();
  repo.empty();
});

describe('bun run ci rust', () => {
  it('refuses a verb it does not know', async () => {
    await expect(main(['fmt'])).rejects.toThrow('usage: bun run ci rust <clippy|test|');
    await expect(main([])).rejects.toThrow('usage: bun run ci rust');
  });

  it('refuses a workspace that is not there, naming it', async () => {
    const run = main(['clippy', '--only', 'server, tv.gone,tv.lost']);

    await expect(run).rejects.toThrow('unknown workspace(s): tv.gone, tv.lost');
    await expect(main(['clippy', '--only', 'tv.gone'])).rejects.toThrow('tv.gone');
    expect(shell.calls).toEqual([]);
  });

  it('runs once in a workspace that holds no package of its own', async () => {
    repo.write({ 'modules/lib/Cargo.toml': '[workspace]\nmembers = []\n' });

    await main(['clippy', '--only', 'lib']);

    expect(shell.calls.map((call) => call.cwd)).toEqual([repo.at('modules/lib')]);
  });
});

describe('bun run ci rust clippy', () => {
  it('lints every workspace, then again with the features a bundle ships', async () => {
    await main(['clippy']);

    expect(shell.calls.map((call) => [call.cwd, call.command])).toEqual([
      [repo.at('server'), `cargo clippy --workspace --all-targets -- ${DENIED}`],
      [repo.at('modules/tv.plain/server'), `cargo clippy --all-targets -- ${DENIED}`],
      [repo.at('modules/tv.shipped/server'), `cargo clippy --all-targets -- ${DENIED}`],
      [
        repo.at('modules/tv.shipped/server'),
        `cargo clippy --all-targets --features local,gpu -- ${DENIED}`,
      ],
    ]);
    expect(logged()).toContain('clippy with features: every workspace passed');
  });

  it('gives every module one target directory, and none of them debug info', async () => {
    await main(['clippy', '--only', 'server, tv.plain,']);

    expect(shell.calls.map((call) => call.env.CARGO_TARGET_DIR)).toEqual([
      process.env.CARGO_TARGET_DIR,
      repo.at('target/kmod'),
    ]);
    expect(shell.calls.map((call) => call.env.CARGO_PROFILE_DEV_DEBUG)).toEqual(['0', '0']);
  });

  it('goes through every workspace before it fails', async () => {
    shell.reply = (call) => ({ exitCode: call.cwd?.includes('shipped') ? 0 : 101 });

    await expect(main(['clippy'])).rejects.toThrow('clippy failed in: server, tv.plain');
    expect(shell.calls).toHaveLength(3);
  });
});

describe('bun run ci rust test', () => {
  it('joins the report of every run in one file and leaves no partial behind', async () => {
    shell.reply = (call) => writesReport(call.command);

    await main(['test', '--only', 'server,tv.shipped']);

    const partials = [
      repo.at('server/lcov.part.info'),
      repo.at('modules/tv.shipped/server/lcov.part.info'),
      repo.at('modules/tv.shipped/server/lcov.features.info'),
    ];
    expect(repo.read('server/lcov.info')).toBe(
      partials.map((at) => `SF:${at}\nend_of_record`).join('\n'),
    );
    expect(partials.filter((at) => existsSync(at))).toEqual([]);
    expect(logged()).toContain('3 run(s) measured, lcov: 3 files');
    expect(shell.commands().at(-1)).toContain('cargo llvm-cov --features local,gpu --lcov');
  });

  it('counts only the runs that left a report', async () => {
    await main(['test', '--only', 'tv.plain']);

    expect(repo.read('server/lcov.info')).toBe('');
    expect(logged()).toContain('0 run(s) measured, lcov: 0 files');
  });

  it('points the server at one side of its tests', async () => {
    await main(['test', '--only', 'server', '--part', 'host']);

    expect(shell.commands()[0]).toContain('llvm-cov -p kroma-module-supervisor -p');
  });

  it('refuses a part it does not know before it runs anything', async () => {
    const run = main(['test', '--part', 'half']);

    await expect(run).rejects.toThrow("--part is one of core, host, not 'half'");
    expect(shell.calls).toEqual([]);
  });

  it('drops the report of an earlier run when the tests fail', async () => {
    repo.write({ 'server/lcov.info': 'SF:old' });
    shell.reply = () => ({ exitCode: 1 });

    await expect(main(['test', '--only', 'server'])).rejects.toThrow('test failed in: server');
    expect(existsSync(repo.at('server/lcov.info'))).toBe(false);
  });
});

describe('bun run ci rust wasm-test', () => {
  it('builds the runner once, then tests each module as a component', async () => {
    await main(['wasm-test']);

    expect(shell.calls.map((call) => [call.cwd, call.command])).toEqual([
      [
        repo.at('server/crates/kroma-wasm-test-runner'),
        `cargo build --profile wasm-test-runner --target-dir ${repo.at('target/wasm-test-runner')}`,
      ],
      [repo.at('modules/tv.plain/server'), 'cargo test --target wasm32-wasip2 --no-fail-fast'],
      [
        repo.at('modules/tv.shipped/server'),
        'cargo test --target wasm32-wasip2 --no-fail-fast --features local,gpu',
      ],
    ]);
    expect(logged()).toContain('| tv.plain | 0 s | passed |');
  });

  it('has nothing to do for the server alone', async () => {
    await main(['wasm-test', '--only', 'server']);

    expect(shell.calls).toEqual([]);
    expect(logged()).toContain('no module workspace to run as a component');
  });

  it('stops when the runner does not build', async () => {
    shell.reply = () => ({ exitCode: 1 });

    await expect(main(['wasm-test'])).rejects.toThrow('the wasm test runner did not build');
    expect(shell.calls).toHaveLength(1);
  });

  it('reports every module before it fails on the ones that did not pass', async () => {
    shell.reply = (call) => ({ exitCode: call.cwd?.includes('tv.plain') ? 1 : 0 });

    await expect(main(['wasm-test'])).rejects.toThrow('the component run failed in: tv.plain');
    expect(logged()).toContain('| tv.plain | 0 s | failed |');
    expect(logged()).toContain('| tv.shipped | 0 s | passed |');
  });
});

describe('bun run ci rust audit', () => {
  it('audits the workspaces that hold a module', async () => {
    await main(['audit']);

    expect(shell.calls).toMatchObject([
      {
        cwd: repo.path,
        command: `bun packages/cli/src/cli.ts audit ${repo.at('modules/tv.plain')}`,
      },
    ]);
  });

  it('has nothing to audit in the server', async () => {
    await main(['audit', '--only', 'server']);

    expect(shell.calls).toEqual([]);
    expect(logged()).toContain('no module to audit');
  });

  it('fails when the audit does', async () => {
    shell.reply = () => ({ exitCode: 1 });

    await expect(main(['audit'])).rejects.toThrow('attempted something it does not declare');
  });
});
