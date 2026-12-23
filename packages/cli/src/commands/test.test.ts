import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../cargo', async (importActual) => ({
  ...(await importActual<typeof import('../cargo')>()),
  cargo: vi.fn(),
}));

import { cargo } from '../cargo';
import { testCommand } from './test';

let dir = '';

const ran = () =>
  vi.mocked(cargo).mock.calls.map(([cwd, args]) => [cwd.slice(dir.length + 1), args.join(' ')]);

function put(rel: string, text = ''): void {
  mkdirSync(join(dir, rel, '..'), { recursive: true });
  writeFileSync(join(dir, rel), text);
}

function moduleAt(at: string, id: string, crate = ''): void {
  put(`${at}/module.json`, JSON.stringify({ schemaVersion: 3, id, name: id, version: '0.1.0' }));
  put(`${at}/server/Cargo.toml`, `[package]\nname = "kroma-module"\n${crate}`);
  put(`${at}/server/src/lib.rs`);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-test-cmd-'));
  vi.mocked(cargo).mockReset().mockResolvedValue(0);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

describe('testCommand', () => {
  it('runs the tests of the library, not the empty ones of main.rs and the docs', async () => {
    moduleAt('notes', 'tv.acme.notes');

    const code = await testCommand({ args: [], cwd: join(dir, 'notes') });

    expect(code).toBe(0);
    expect(ran()).toEqual([['notes/server', 'test --lib']]);
  });

  it('adds the suites of tests/ when the crate has some, and the features it is built with', async () => {
    moduleAt('notes', 'tv.acme.notes', '[package.metadata.kmod]\nfeatures = ["local"]\n');
    put('notes/server/tests/conformance.rs');

    await testCommand({ args: [], cwd: join(dir, 'notes') });

    expect(ran()).toEqual([['notes/server', 'test --lib --test * --features local']]);
  });

  it('runs the tests of a crate that is a binary alone', async () => {
    moduleAt('notes', 'tv.acme.notes');
    rmSync(join(dir, 'notes/server/src/lib.rs'));

    await testCommand({ args: [], cwd: join(dir, 'notes') });

    expect(ran()).toEqual([['notes/server', 'test --bins']]);
  });

  it('reads a word that is no module’s folder as part of a test’s name', async () => {
    moduleAt('modules/tv.acme.notes', 'tv.acme.notes');
    moduleAt('modules/tv.acme.todo', 'tv.acme.todo');

    await testCommand({ args: ['modules/tv.acme.todo', 'a_note', 'is_gone'], cwd: dir });

    expect(ran()).toEqual([['modules/tv.acme.todo/server', 'test --lib -- a_note is_gone']]);
  });

  it('runs every module of a set and names the ones that failed', async () => {
    moduleAt('modules/tv.acme.notes', 'tv.acme.notes');
    moduleAt('modules/tv.acme.todo', 'tv.acme.todo');
    vi.mocked(cargo).mockResolvedValueOnce(101);

    const code = await testCommand({ args: [], cwd: dir });

    expect(code).toBe(1);
    expect(ran()).toHaveLength(2);
    expect(console.error).toHaveBeenCalledWith('tests failed: tv.acme.notes');
  });

  it('says a page alone has no tests to run', async () => {
    put(
      'page/module.json',
      JSON.stringify({ schemaVersion: 3, id: 'tv.acme.page', name: 'Page', version: '0.1.0' }),
    );

    const code = await testCommand({ args: [], cwd: join(dir, 'page') });

    expect(code).toBe(0);
    expect(cargo).not.toHaveBeenCalled();
    expect(console.log).toHaveBeenCalledWith('tv.acme.page: no component, so no cargo tests');
  });
});
