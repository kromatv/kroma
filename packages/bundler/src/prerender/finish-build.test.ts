import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type FinishBuildOptions, finishBuild } from './finish-build';

const ENTRY = '/assets/index-A1b2C3d4.js';
const SHELL = [
  '<!DOCTYPE html><html><head>',
  `<link rel="modulepreload" href="${ENTRY}" fetchPriority="low"/>`,
  '</head><body>',
  `<script type="module" async="" src="${ENTRY}"></script>`,
  'x'.repeat(2048),
  '</body></html>',
].join('');

let root = '';

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'kroma-finish-'));
  await mkdir(join(root, 'dist/client/fr'), { recursive: true });
  await writeFile(join(root, 'dist/client/_shell.html'), SHELL);
  await writeFile(join(root, 'dist/client/fr/index.html'), SHELL);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function run(hook: Plugin['writeBundle'] | Plugin['buildApp'], self: object, args: object[]) {
  const handler = typeof hook === 'object' ? hook.handler : hook;
  return handler && Reflect.apply(handler, self, args);
}

function built(options: FinishBuildOptions = { precompress: true }) {
  const info = vi.fn();
  const client = { config: { root, build: { outDir: 'dist/client' }, logger: { info } } };
  const { writeBundle, buildApp } = finishBuild(options);
  const files = { 'index-A1b2C3d4.js': {}, '_shell.html': {} };
  return {
    info,
    write: (name: string) =>
      run(writeBundle, { environment: { name } }, [{ dir: join(root, 'dist/client') }, files]),
    build: () => run(buildApp, {}, [{ environments: { client } }]),
  };
}

describe('finishBuild', () => {
  it('sorts after the prerender, on both axes', () => {
    const plugin = finishBuild({ precompress: false });

    expect(plugin.enforce).toBe('post');
    expect(plugin.buildApp).toMatchObject({ order: 'post' });
  });

  it('preloads the entry at high priority on every built page', async () => {
    await built({ precompress: false }).build();

    for (const page of ['dist/client/_shell.html', 'dist/client/fr/index.html']) {
      expect(await readFile(join(root, page), 'utf8')).toContain(
        `<link rel="modulepreload" href="${ENTRY}" fetchPriority="high"/>`,
      );
    }
  });

  it('leaves a build with no client environment alone', async () => {
    const { handler } = finishBuild({ precompress: true }).buildApp as {
      handler: (b: unknown) => Promise<void>;
    };

    await handler({ environments: {} });

    expect(await readFile(join(root, 'dist/client/_shell.html'), 'utf8')).toBe(SHELL);
  });

  it('compresses the pages only when asked to', async () => {
    const shell = join(root, 'dist/client/_shell.html');

    const plain = built({ precompress: false });
    plain.write('client');
    await plain.build();
    expect(existsSync(`${shell}.br`)).toBe(false);

    await built({ precompress: true }).build();
    expect(existsSync(`${shell}.br`)).toBe(true);
    expect(existsSync(`${shell}.gz`)).toBe(true);
  });

  it('starts on the assets as soon as the browser build has written them', async () => {
    const script = join(root, 'dist/client/index-A1b2C3d4.js');
    await writeFile(script, 'console.log("kroma");'.repeat(200));
    const { info, write, build } = built();

    write('client');
    await vi.waitFor(() => expect(existsSync(`${script}.gz`)).toBe(true));
    await build();

    expect(existsSync(join(root, 'dist/client/_shell.html.br'))).toBe(true);
    expect(info).toHaveBeenCalledWith('precompress: 3 assets, 8 KiB saved');
  });

  it('leaves what a server build writes alone', async () => {
    const script = join(root, 'dist/client/index-A1b2C3d4.js');
    const { info, write, build } = built();

    write('ssr');
    await build();

    expect(existsSync(`${script}.br`)).toBe(false);
    expect(info).toHaveBeenCalledWith(expect.stringMatching(/^precompress: 2 assets, /));
  });
});
