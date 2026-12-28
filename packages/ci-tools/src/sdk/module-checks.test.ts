import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkModules, saysItBreaks } from './module-checks';

const { shell, repo } = await vi.hoisted(() => import('../shell-and-repo.fixture'));

vi.mock('bun', () => ({ $: shell.$ }));

const DIR = '/modules';
const CHECK_PAGES = 'bun run kroma check --no-rust';
const TEST_PAGES = 'bun run kroma test --no-rust';
const TARBALL = repo.at('sdk/kromatv-sdk-0.0.0-ci.7.tgz');
const STAGED = `bun add --exact --ignore-scripts @kromatv/sdk@${TARBALL}`;
const CANARY = 'bun add --exact --ignore-scripts @kromatv/sdk@canary';

const checks = { leg: 'pages', dir: DIR, out: repo.at('sdk') } as const;
const logged = () => vi.mocked(console.log).mock.calls.flat().join('\n');

function eventOf(payload: unknown): void {
  repo.write({ 'event.json': JSON.stringify(payload) });
  vi.stubEnv('GITHUB_EVENT_PATH', repo.at('event.json'));
}

const titled = (title: string) => eventOf({ pull_request: { title } });

function failsOn(...installs: string[]): void {
  let installed = '';
  shell.reply = ({ command }) => {
    if (command.startsWith('bun add')) {
      installed = command;
      return {};
    }
    return { exitCode: installs.includes(installed) ? 1 : 0 };
  };
}

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.stubEnv('GITHUB_STEP_SUMMARY', '');
  repo.write({ 'sdk/kromatv-sdk-0.0.0-ci.7.tgz': '' });
  titled('feat(sdk): add a hook');
});

afterEach(() => {
  shell.reset();
  repo.empty();
});

describe('checkModules', () => {
  it('installs the staged SDK in the repository of the modules and runs one check', async () => {
    await checkModules(checks);

    expect(shell.commands()).toEqual([STAGED, CHECK_PAGES, TEST_PAGES]);
    expect(new Set(shell.calls.map((call) => call.cwd))).toEqual(new Set([DIR]));
    expect(logged()).toContain('kromatv/modules passes on this SDK (pages)');
  });

  it('fails for what passes on the SDK of main', async () => {
    failsOn(STAGED);

    await expect(checkModules(checks)).rejects.toThrow('fails on this one (pages)');
    expect(shell.commands()).toEqual([
      STAGED,
      CHECK_PAGES,
      TEST_PAGES,
      CANARY,
      CHECK_PAGES,
      TEST_PAGES,
    ]);
  });

  it('only warns when the title says it breaks something', async () => {
    titled('feat(sdk)!: take a hook away');
    failsOn(STAGED);

    await checkModules(checks);

    expect(shell.commands()).toEqual([STAGED, CHECK_PAGES, TEST_PAGES]);
    expect(logged()).toContain('::warning::kromatv/modules has to follow this break (pages)');
  });

  it('only warns when the SDK of main fails too', async () => {
    failsOn(STAGED, CANARY);

    await checkModules(checks);

    expect(logged()).toContain('::warning::kromatv/modules fails on the SDK of main too (pages)');
  });
});

describe('saysItBreaks', () => {
  it('reads the title of a pull request', () => {
    titled('refactor(kit)!: rename a prop');
    expect(saysItBreaks()).toBe(true);

    titled('refactor(kit): rename a file');
    expect(saysItBreaks()).toBe(false);
  });

  it('reads the commit a push brought, down to its footer', () => {
    eventOf({ head_commit: { message: 'feat(sdk): a hook (#1)\n\nBREAKING CHANGE: one is gone' } });

    expect(saysItBreaks()).toBe(true);
  });

  it('is false for a run that is for no change', () => {
    eventOf({ inputs: null });
    expect(saysItBreaks()).toBe(false);

    vi.stubEnv('GITHUB_EVENT_PATH', '');
    expect(saysItBreaks()).toBe(false);
  });
});
