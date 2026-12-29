import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createBuilder, type Plugin, type ViteBuilder } from 'vite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bootParts, type BootPartsOptions } from './boot-parts';

const calls = (count: number, name: string) => `
  export const ${name} = [${'Object.freeze({}),'.repeat(count)}];
  globalThis.ran = [...(globalThis.ran ?? []), '${name}'];
`;

const FILES = {
  'node_modules/react/index.js': calls(700, 'react'),
  'src/kit.js': `import '../node_modules/react/index.js'; ${calls(700, 'kit')}`,
  'src/screen.js': calls(700, 'screen'),
  'src/opening.js': 'globalThis.opened = PAGE_FILES;',
  'src/main.js': [
    "import { kit } from './kit.js';",
    "globalThis.boot = [kit, () => import('./screen.js')];",
  ].join('\n'),
};

const ELSEWHERE = 'https://elsewhere.test/script.js';

let root = '';

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'kroma-parts-'));
  for (const [name, source] of Object.entries(FILES)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), source);
  }
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const pageOf = (entry: string) =>
  `<html><body><script type="module" async="" src="/${entry}"></script></body></html>`;

const pageWithHead = (entry: string) => `<head></head>${pageOf(entry)}`;

/** Writes the page a prerender would, once every environment is built. */
function prerender(started: (entry: string) => string): Plugin {
  let entry = '';
  return {
    name: 'prerender',
    writeBundle(_options, bundle) {
      entry =
        Object.values(bundle).find((file) => 'isEntry' in file && file.isEntry)?.fileName ?? '';
    },
    buildApp: {
      order: 'post',
      async handler() {
        await writeFile(join(root, 'dist/_shell.html'), started(entry));
      },
    },
  };
}

async function buildClient(builder: ViteBuilder): Promise<void> {
  const { client } = builder.environments;
  if (client) {
    await builder.build(client);
  }
}

async function build(started = pageOf, options?: BootPartsOptions) {
  const builder = await createBuilder({
    configFile: false,
    logLevel: 'silent',
    root,
    plugins: [prerender(started), bootParts(options)],
    builder: { buildApp: buildClient },
    build: { rolldownOptions: { input: join(root, 'src/main.js'), external: [ELSEWHERE] } },
  });
  await builder.buildApp();
  return readFileSync(join(root, 'dist/_shell.html'), 'utf8');
}

const partsOf = (page: string): string[] =>
  JSON.parse(/for\(const part of (\[.*?\])\)/.exec(page)?.[1] ?? '[]');

const namesOf = (parts: readonly string[]): string[] =>
  parts.map((part) => part.replace(/-[\w-]{8}\.js$/, ''));

describe('bootParts', () => {
  it('has the page import the packages, then the client, then what starts them', async () => {
    const parts = partsOf(await build());

    expect(namesOf(parts)).toEqual(['/assets/boot-0', '/assets/boot-1', '/assets/main']);
    expect(parts.every((part) => existsSync(join(root, 'dist', part)))).toBe(true);
  });

  it('leaves what the first screen does not need in a file of its own', async () => {
    const parts = partsOf(await build());

    const code = parts.map((part) => readFileSync(join(root, 'dist', part), 'utf8'));

    expect(
      code.map((text) => /"(react|kit|screen)"|`(react|kit|screen)`/.exec(text)?.[0].slice(1, -1)),
    ).toEqual(['react', 'kit', undefined]);
  });

  it('has the page run the script that opens it, which knows what the client starts from', async () => {
    const ahead = { pages: { screen: ['src/screen.js'] }, script: 'src/opening.js' };

    const page = await build(pageWithHead, { ahead });

    const known = /const PAGE_FILES=(\{.*?\});/.exec(page)?.[1] ?? '';
    expect(JSON.parse(known)).toEqual({
      boot: partsOf(page),
      later: [],
      sheet: '',
      ahead: { screen: { scripts: [], words: {} } },
    });
    expect(page).toContain('globalThis.opened=PAGE_FILES');
  });

  it('cuts a client that starts from a script of another site too', async () => {
    writeFileSync(join(root, 'src/main.js'), `import '${ELSEWHERE}'; ${FILES['src/main.js']}`);

    const parts = partsOf(await build());

    const own = parts.filter((part) => !part.includes(ELSEWHERE));
    expect(namesOf(own)).toEqual(['/assets/boot-0', '/assets/boot-1', '/assets/main']);
  });

  it('fails a build none of whose pages starts from its entry', async () => {
    await expect(build(() => pageOf('assets/other.js'))).rejects.toThrow(
      /No page of .*dist starts from \/assets\/main-/,
    );
  });
});
