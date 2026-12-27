import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { exec } from './exec';
import { manifestOf, put } from './module-files.fixture';
import { pageTestsPass } from './page-tests';
import { findProjects } from './project';

vi.mock('./exec', () => ({ exec: vi.fn() }));

const PACKAGES = ['@testing-library/react', 'jsdom', 'react-dom', 'vitest'];

let dir = '';

const write = (rel: string, content: string | object = '') => put(join(dir, rel), content);

function install(...names: string[]): void {
  for (const name of names) {
    write(`node_modules/${name}/package.json`, { name });
  }
}

function pageAt(at: string, id: string): void {
  write(`${at}/module.json`, manifestOf({ id, name: id }));
  write(`${at}/ui/src/module.tsx`);
  write(`${at}/ui/src/pages/Notes.test.tsx`);
}

const run = (...names: string[]) =>
  pageTestsPass(findProjects([], dir), { names, cwd: dir, sdk: join(dir, 'sdk') });

const ran = () => vi.mocked(exec).mock.calls.map(([command, args]) => [command, ...args].join(' '));

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-page-tests-'));
  write('sdk/testing/vitest.js');
  vi.mocked(exec).mockReset().mockResolvedValue({ exitCode: 0, stdout: '', stderr: '' });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('pageTestsPass', () => {
  it('runs every module with a page test against the host the SDK carries', async () => {
    install(...PACKAGES);
    pageAt('modules/tv.acme.notes', 'tv.acme.notes');
    pageAt('modules/tv.acme.todo', 'tv.acme.todo');
    write('modules/tv.acme.untested/module.json', manifestOf({ id: 'tv.acme.untested' }));

    expect(await run()).toBe(true);
    expect(ran()).toEqual([
      `bun x vitest run modules/tv.acme.notes/ui modules/tv.acme.todo/ui --config ${dir}/sdk/testing/vitest.js`,
    ]);
  });

  it('runs the tests whose name holds one of the words, as they are written', async () => {
    install(...PACKAGES);
    pageAt('modules/tv.acme.notes', 'tv.acme.notes');

    await run('is gone', 'a note?');

    expect(ran()[0]).toContain('--testNamePattern is gone|a note\\? --passWithNoTests');
  });

  it('leaves the configuration to a project that has its own', async () => {
    install(...PACKAGES);
    pageAt('modules/tv.acme.notes', 'tv.acme.notes');
    write('vitest.config.ts');

    await run();

    expect(ran()).toEqual(['bun x vitest run modules/tv.acme.notes/ui']);
  });

  it('fails with the tests', async () => {
    install(...PACKAGES);
    pageAt('modules/tv.acme.notes', 'tv.acme.notes');
    vi.mocked(exec).mockResolvedValue({ exitCode: 1, stdout: '', stderr: '' });

    expect(await run()).toBe(false);
  });

  it('names the packages a project with page tests has not installed', async () => {
    install('react-dom', 'vitest');
    pageAt('modules/tv.acme.notes', 'tv.acme.notes');

    expect(await run()).toBe(false);
    expect(exec).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(
      'the page tests need @testing-library/react, jsdom: bun add -d @testing-library/react jsdom',
    );
  });

  it('has nothing to run for a module without one', async () => {
    write('modules/tv.acme.notes/module.json', manifestOf({ id: 'tv.acme.notes' }));

    expect(await run()).toBe(true);
    expect(exec).not.toHaveBeenCalled();
  });

  it('leaves them to `bun run test` where the CLI carries no host', async () => {
    pageAt('modules/tv.acme.notes', 'tv.acme.notes');

    const passed = await pageTestsPass(findProjects([], dir), { names: [], cwd: dir });

    expect(passed).toBe(true);
    expect(exec).not.toHaveBeenCalled();
  });
});
