import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type ThirdPartyNoticesOptions, thirdPartyNotices } from './third-party-notices';

interface Emitted {
  fileName: string;
  source: string;
}

interface Hooks {
  apply: string;
  applyToEnvironment: (environment: { name: string }) => boolean;
  generateBundle: (
    this: { emitFile: (file: Emitted) => void },
    options: unknown,
    bundle: Record<
      string,
      { type: string; modules?: Record<string, unknown>; originalFileNames?: string[] }
    >,
  ) => void;
}

function project(): { root: string; module: string } {
  const root = mkdtempSync(join(tmpdir(), 'notices-'));
  const pkg = join(root, 'node_modules', 'react');
  mkdirSync(pkg, { recursive: true });
  writeFileSync(
    join(pkg, 'package.json'),
    JSON.stringify({ name: 'react', version: '19.3.0', license: 'MIT' }),
  );
  writeFileSync(join(pkg, 'LICENSE'), 'React MIT text');
  mkdirSync(join(root, 'fonts'));
  writeFileSync(join(root, 'fonts', 'OFL.txt'), 'Font OFL text');
  writeFileSync(
    join(root, 'fonts', 'third-party.json'),
    JSON.stringify([
      {
        name: 'Hanken Grotesk',
        version: '3.013',
        license: 'OFL-1.1',
        source: 'https://github.com/marcologous/hanken-grotesk',
        files: ['hanken.woff2'],
        notice: 'OFL.txt',
      },
    ]),
  );
  return { root, module: join(pkg, 'index.js') };
}

function hooksOf(options: ThirdPartyNoticesOptions): Hooks {
  return thirdPartyNotices(options) as unknown as Hooks;
}

function build(options: ThirdPartyNoticesOptions, root: string, module: string): Emitted[] {
  const hooks = hooksOf(options);
  const emitted: Emitted[] = [];
  hooks.generateBundle.call(
    { emitFile: (file) => emitted.push(file) },
    {},
    {
      'index.js': { type: 'chunk', modules: { [module]: {}, [join(root, 'src/main.tsx')]: {} } },
      'style.css': { type: 'asset', originalFileNames: [] },
      'hanken.woff2': { type: 'asset', originalFileNames: [join(root, 'fonts', 'hanken.woff2')] },
    },
  );
  return emitted;
}

describe('thirdPartyNotices', () => {
  it('writes the title and the bundled packages, for a build only', () => {
    const { root, module } = project();

    const [file] = build({ title: 'KROMA web' }, root, module);

    expect(thirdPartyNotices({ title: 'x' }).apply).toBe('build');
    expect(file?.fileName).toBe('THIRD-PARTY-NOTICES.txt');
    expect(file?.source).toMatch(/^KROMA web\n\n\nJavaScript packages\n/);
    expect(file?.source).toContain('  react 19.3.0  MIT');
    expect(file?.source).toContain('React MIT text');
    expect(file?.source).toContain('Files\n=====\n\n  Hanken Grotesk 3.013  OFL-1.1');
  });

  it('lists the package a file of the build was made from', () => {
    const { module } = project();
    const hooks = hooksOf({ title: 'T' });
    const emitted: Emitted[] = [];

    hooks.generateBundle.call(
      { emitFile: (file) => emitted.push(file) },
      {},
      { 'react.json': { type: 'asset', originalFileNames: [module] } },
    );

    expect(emitted[0]?.source).toContain('  react 19.3.0  MIT');
  });

  it('lists a vendored table the bundle carries as a module', () => {
    const { root, module } = project();
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'src', 'Unicode.txt'), 'Unicode text');
    writeFileSync(
      join(root, 'src', 'third-party.json'),
      JSON.stringify([
        {
          name: 'Unicode CLDR',
          version: '48.0',
          license: 'Unicode-3.0',
          source: 'https://github.com/unicode-org/cldr',
          files: ['main.tsx'],
          notice: 'Unicode.txt',
        },
      ]),
    );

    const [file] = build({ title: 'T' }, root, module);

    expect(file?.source).toContain('  Unicode CLDR 48.0  Unicode-3.0');
    expect(file?.source).toContain('Unicode text');
  });

  it('lists no files where none of them names its terms', () => {
    const { root, module } = project();
    rmSync(join(root, 'fonts', 'third-party.json'));

    const [file] = build({ title: 'T' }, root, module);

    expect(file?.source).not.toContain('Files\n=====');
  });

  it('runs for the client environment, never for the server render', () => {
    const hooks = hooksOf({ title: 'T' });

    const runs = ['client', 'ssr'].map((name) => hooks.applyToEnvironment({ name }));

    expect(runs).toEqual([true, false]);
  });

  it('writes the same packages to third-party-licenses.json', () => {
    const { root, module } = project();

    const [, json] = build({ title: 'T' }, root, module);

    expect(json?.fileName).toBe('third-party-licenses.json');
    expect(JSON.parse(json?.source ?? '')).toEqual({
      texts: ['Font OFL text', 'React MIT text'],
      entries: [
        {
          kind: 'asset',
          name: 'Hanken Grotesk',
          version: '3.013',
          license: 'OFL-1.1',
          source: 'https://github.com/marcologous/hanken-grotesk',
          texts: [0],
        },
        { kind: 'npm', name: 'react', version: '19.3.0', license: 'MIT', source: null, texts: [1] },
      ],
    });
  });
});
