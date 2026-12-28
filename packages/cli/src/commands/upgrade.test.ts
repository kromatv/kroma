import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { exec } from '../exec';
import { manifestOf, put } from '../module-files.fixture';
import { changesSince, upgradeCommand } from './upgrade';

const ran = vi.hoisted(() => ({ exec: vi.fn<typeof exec>() }));
vi.mock('../exec', () => ({ exec: ran.exec }));

const CHANGELOG = `# Changelog

What each release changed for a module.

## 0.1.42

### New

- draw a map

## 0.1.41

### Fixed

- keep the last search

## 0.1.40

### New

- add a tab
`;

let cwd = '';
let printed: string[] = [];

function depends(range: string, field = 'dependencies') {
  put(join(cwd, 'package.json'), JSON.stringify({ [field]: { '@kromatv/sdk': range } }));
}

function install(version: string, changelog?: string) {
  const sdk = join(cwd, 'node_modules/@kromatv/sdk');
  put(join(sdk, 'package.json'), JSON.stringify({ name: '@kromatv/sdk', version }));
  if (changelog !== undefined) {
    put(join(sdk, 'CHANGELOG.md'), changelog);
  }
}

function addModule(dir: string) {
  put(join(cwd, dir, 'module.json'), JSON.stringify(manifestOf({ library: true })));
}

function npmServes(version: string, exitCodes: Record<string, number> = {}) {
  npmServesWith({ version, changelog: CHANGELOG }, exitCodes);
}

function npmServesWith(
  { version, changelog }: { version: string; changelog?: string },
  exitCodes: Record<string, number> = {},
) {
  ran.exec.mockImplementation(async (_, args) => {
    if (args[0] === 'add') {
      install(version, changelog);
    }
    return { exitCode: exitCodes[args.join(' ')] ?? 0, stdout: '', stderr: '' };
  });
}

const commands = () =>
  ran.exec.mock.calls.map(([command, args, options]) => [
    [command, ...args].join(' '),
    options.cwd.slice(cwd.length),
  ]);

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'kroma-upgrade-'));
  printed = [];
  ran.exec.mockReset();
  vi.spyOn(console, 'log').mockImplementation((line: string) => {
    printed.push(line);
  });
});

describe('changesSince', () => {
  it('keeps the releases after the version, newest first', () => {
    const changes = changesSince(CHANGELOG, '0.1.40');

    expect(changes).toBe(
      '## 0.1.42\n\n### New\n\n- draw a map\n\n## 0.1.41\n\n### Fixed\n\n- keep the last search',
    );
  });

  it('counts the release a canary comes before', () => {
    const changes = changesSince(CHANGELOG, '0.1.42-canary.7');

    expect(changes).toBe('## 0.1.42\n\n### New\n\n- draw a map');
  });

  it('is empty when nothing came after the version', () => {
    expect(changesSince(CHANGELOG, '0.1.42')).toBe('');
  });
});

describe('upgradeCommand', () => {
  it('installs the version, says what changed, then syncs and checks with it', async () => {
    depends('^0.1.41');
    install('0.1.41');
    addModule('');
    npmServes('0.1.42');

    const code = await upgradeCommand({ to: 'latest', cwd });

    expect(code).toBe(0);
    expect(commands()).toEqual([
      ['bun add @kromatv/sdk@latest', ''],
      ['bun run kroma point sync', ''],
      ['bun run kroma check', ''],
    ]);
    expect(printed).toEqual([
      '\nupgraded @kromatv/sdk 0.1.41 -> 0.1.42',
      '\n## 0.1.42\n\n### New\n\n- draw a map\n',
    ]);
  });

  it('keeps an exact version exact, and syncs each module of a repository', async () => {
    depends('0.1.41', 'devDependencies');
    install('0.1.41');
    addModule('modules/tv.acme.map');
    addModule('modules/tv.acme.notes');
    npmServes('0.1.42');

    await upgradeCommand({ to: '0.1.42', cwd });

    expect(commands()).toEqual([
      ['bun add --exact @kromatv/sdk@0.1.42', ''],
      ['bun run kroma point sync', '/modules/tv.acme.map'],
      ['bun run kroma point sync', '/modules/tv.acme.notes'],
      ['bun run kroma check', ''],
    ]);
  });

  it('writes what changed to a file too when given one', async () => {
    depends('^0.1.41');
    install('0.1.41');
    addModule('');
    npmServes('0.1.42');

    await upgradeCommand({ to: 'latest', notes: 'pr.md', cwd });

    expect(readFileSync(join(cwd, 'pr.md'), 'utf8')).toBe('## 0.1.42\n\n### New\n\n- draw a map\n');
  });

  it('checks nothing when the version is the one already there', async () => {
    depends('^0.1.42');
    install('0.1.42');
    npmServes('0.1.42');

    const code = await upgradeCommand({ to: 'latest', notes: 'pr.md', cwd });

    expect(code).toBe(0);
    expect(commands()).toEqual([['bun add @kromatv/sdk@latest', '']]);
    expect(printed).toEqual(['@kromatv/sdk is already 0.1.42']);
    expect(existsSync(join(cwd, 'pr.md'))).toBe(false);
  });

  it('says nothing of the changes when it goes back, or the SDK lists none', async () => {
    depends('^0.1.42');
    install('0.1.43');
    addModule('');
    npmServes('0.1.42');

    await upgradeCommand({ to: '0.1.42', cwd });

    expect(printed).toEqual(['\nupgraded @kromatv/sdk 0.1.43 -> 0.1.42']);
  });

  it('says nothing of the changes when the SDK comes without its changelog', async () => {
    depends('^0.1.41');
    install('0.1.41');
    addModule('');
    npmServesWith({ version: '0.1.42' });

    const code = await upgradeCommand({ to: 'latest', notes: 'pr.md', cwd });

    expect(code).toBe(0);
    expect(printed).toEqual(['\nupgraded @kromatv/sdk 0.1.41 -> 0.1.42']);
    expect(readFileSync(join(cwd, 'pr.md'), 'utf8')).toBe('\n');
  });

  it('stops at a version bun cannot install', async () => {
    depends('^0.1.41');
    install('0.1.41');
    ran.exec.mockResolvedValue({ exitCode: 3, stdout: '', stderr: '' });

    const code = await upgradeCommand({ to: '9.9.9', cwd });

    expect(code).toBe(3);
    expect(ran.exec).toHaveBeenCalledOnce();
  });

  it('checks the module and fails when a contract cannot be refreshed', async () => {
    depends('^0.1.41');
    install('0.1.41');
    addModule('');
    npmServes('0.1.42', { 'run kroma point sync': 1 });

    const code = await upgradeCommand({ to: 'latest', cwd });

    expect(code).toBe(1);
    expect(commands().at(-1)).toEqual(['bun run kroma check', '']);
  });

  it('fails as the check does', async () => {
    depends('^0.1.41');
    install('0.1.41');
    addModule('');
    npmServes('0.1.42', { 'run kroma check': 2 });

    expect(await upgradeCommand({ to: 'latest', cwd })).toBe(2);
  });

  it('refuses a folder that does not depend on the SDK', async () => {
    await expect(upgradeCommand({ to: 'latest', cwd })).rejects.toThrow('no @kromatv/sdk in');

    put(join(cwd, 'package.json'), '{}');

    await expect(upgradeCommand({ to: 'latest', cwd })).rejects.toThrow('no @kromatv/sdk in');
  });

  it('asks for an install when the SDK is not there yet', async () => {
    depends('^0.1.41');

    await expect(upgradeCommand({ to: 'latest', cwd })).rejects.toThrow('run `bun install` first');
  });
});
