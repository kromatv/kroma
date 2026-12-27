import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../cargo', async (importActual) => ({
  ...(await importActual<typeof import('../cargo')>()),
  cargo: vi.fn(),
}));
vi.mock('../page-tests', () => ({ pageTestsPass: vi.fn() }));
vi.mock('../component-tests', () => ({ componentTestArgs: vi.fn() }));

import { manifestOf, put } from '../module-files.fixture';
import { cargo } from '../cargo';
import { componentTestArgs } from '../component-tests';
import { pageTestsPass } from '../page-tests';
import { testCommand } from './test';

let dir = '';

const ran = () =>
  vi.mocked(cargo).mock.calls.map(([cwd, args]) => [cwd.slice(dir.length + 1), args.join(' ')]);

const write = (rel: string, content: string | object = '') => put(join(dir, rel), content);

function moduleAt(at: string, id: string, crate = ''): void {
  write(`${at}/module.json`, manifestOf({ id, name: id }));
  write(`${at}/server/Cargo.toml`, `[package]\nname = "kroma-module"\n${crate}`);
  write(`${at}/server/src/lib.rs`);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-test-cmd-'));
  vi.mocked(cargo).mockReset().mockResolvedValue(0);
  vi.mocked(pageTestsPass).mockReset().mockResolvedValue(true);
  vi.mocked(componentTestArgs).mockReset().mockResolvedValue(['--target', 'wasm']);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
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
    write('notes/server/tests/conformance.rs');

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
    write('page/module.json', manifestOf({ id: 'tv.acme.page', name: 'Page' }));

    const code = await testCommand({ args: [], cwd: join(dir, 'page') });

    expect(code).toBe(0);
    expect(cargo).not.toHaveBeenCalled();
    expect(console.log).toHaveBeenCalledWith('tv.acme.page: no component, so no cargo tests');
  });

  it('runs the page tests of the same modules, by the same words', async () => {
    moduleAt('modules/tv.acme.notes', 'tv.acme.notes');
    moduleAt('modules/tv.acme.todo', 'tv.acme.todo');

    await testCommand({ args: ['modules/tv.acme.todo', 'a_note'], cwd: dir });

    const [projects, tests] = vi.mocked(pageTestsPass).mock.calls[0] ?? [];
    expect(projects?.map(({ manifest }) => manifest.id)).toEqual(['tv.acme.todo']);
    expect(tests).toEqual({ names: ['a_note'], cwd: dir });
  });

  it('runs the page tests alone when asked to, and fails with them', async () => {
    moduleAt('notes', 'tv.acme.notes');
    vi.mocked(pageTestsPass).mockResolvedValue(false);

    const code = await testCommand({ args: [], rust: false, cwd: join(dir, 'notes') });

    expect(code).toBe(1);
    expect(cargo).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith('tests failed: the page tests');
  });

  it('runs the cargo tests alone, as components, when asked to', async () => {
    moduleAt('notes', 'tv.acme.notes');
    const cwd = join(dir, 'notes');

    const code = await testCommand({ args: ['a_note'], component: true, cwd });

    expect(code).toBe(0);
    expect(ran()).toEqual([['notes/server', 'test --lib --target wasm -- a_note']]);
    expect(componentTestArgs).toHaveBeenCalledWith(cwd, join(cwd, 'server/target'));
    expect(pageTestsPass).not.toHaveBeenCalled();
  });

  it('builds no runner for the tests of this machine', async () => {
    moduleAt('notes', 'tv.acme.notes');

    await testCommand({ args: [], cwd: join(dir, 'notes') });

    expect(componentTestArgs).not.toHaveBeenCalled();
  });
});
