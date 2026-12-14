import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileFunction } from 'node:vm';
import { REMOTE_STYLES } from '@kromatv/module-sdk/shared';
import { MODULE_SCHEMA_VERSION } from '@kromatv/registry';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { openProject } from '../project';
import { buildFrontend } from './build';

const REPO = fileURLToPath(new URL('../../../..', import.meta.url));

let dir = '';

function write(rel: string, body: string): void {
  const at = join(dir, rel);
  mkdirSync(join(at, '..'), { recursive: true });
  writeFileSync(at, body);
}

function bare(): string {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'kroma-fe-')));
  write(
    'module.json',
    JSON.stringify({
      schemaVersion: MODULE_SCHEMA_VERSION,
      id: 'tv.acme.notes',
      name: 'Notes',
      version: '0.1.0',
    }),
  );
  write('locales/en.json', JSON.stringify({ title: 'Notes' }));
  return dir;
}

function withPage(): string {
  bare();
  symlinkSync(join(REPO, 'node_modules'), join(dir, 'node_modules'));
  write(
    'ui/src/module.tsx',
    [
      "import { defineModule } from '@kromatv/module-sdk';",
      "import { lazy } from 'react';",
      '',
      'export default defineModule({',
      "  pages: [{ path: 'notes', component: lazy(() => import('./page')) }],",
      '});',
      '',
    ].join('\n'),
  );
  write(
    'ui/src/page.tsx',
    [
      "import { Button } from '@kromatv/ui/kit';",
      '',
      'export default function NotesPage() {',
      '  const reads = [];',
      "  for (const label of ['first', 'second']) {",
      '    reads.push(() => label);',
      '  }',
      '  return [Button, ...reads.map((read) => read())];',
      '}',
      '',
    ].join('\n'),
  );
  return dir;
}

function withStyledPage(): string {
  withPage();
  write('ui/src/notes.css', '.notes { color: red; }\n');
  write(
    'ui/src/page.tsx',
    [
      "import './notes.css';",
      '',
      'export default function NotesPage() {',
      "  return 'notes';",
      '}',
      '',
    ].join('\n'),
  );
  return dir;
}

const anything: unknown = new Proxy(() => anything, { get: () => anything });

const hostStub = {
  '@kromatv/module-sdk': { defineModule: (options: unknown) => options },
  react: { lazy: (load: unknown) => load },
};

function evaluateNative(out: string): unknown {
  vi.stubGlobal(
    '__KROMA_SHARED__',
    new Proxy(hostStub, { get: (stub, key) => Reflect.get(stub, key) ?? anything }),
  );
  const module = { exports: {} };
  compileFunction(readFileSync(join(out, 'native.js'), 'utf8'), ['module', 'exports'])(
    module,
    module.exports,
  );
  return module.exports;
}

const PageModule = z.object({
  default: z.custom<() => unknown[]>((v) => typeof v === 'function'),
});

const NativeExports = z.object({
  default: z.object({
    pages: z.array(
      z.object({ component: z.custom<() => Promise<unknown>>((v) => typeof v === 'function') }),
    ),
  }),
});

function loadFirstPage(exported: unknown): Promise<unknown> | undefined {
  return NativeExports.parse(exported).default.pages[0]?.component();
}

function emitted(out: string): string {
  return readdirSync(out, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.js'))
    .map((e) => readFileSync(join(e.parentPath, e.name), 'utf8'))
    .join('\n');
}

afterEach(() => {
  if (dir) {
    rmSync(dir, { recursive: true, force: true });
  }
  dir = '';
});

describe('buildFrontend', () => {
  it('builds a remote entry that reads its packages off the host global', async () => {
    const project = openProject(withPage());
    const out = join(dir, 'dist', 'fe');

    const built = await buildFrontend(project, out, 'production');

    const entry = readFileSync(join(out, 'remoteEntry.js'), 'utf8');
    expect(built).toBe(true);
    expect(entry).toContain('("@kromatv/module-sdk")');
    expect(entry).toContain('("react")');
    expect(emitted(out)).toContain('("@kromatv/ui/kit")');
    expect(emitted(out)).toContain('__KROMA_SHARED__');
  }, 60_000);

  it('hands the entry the manifest and the locale catalogs beside it', async () => {
    const project = openProject(withPage());
    const out = join(dir, 'dist', 'fe');

    await buildFrontend(project, out, 'production');

    const entry = readFileSync(join(out, 'remoteEntry.js'), 'utf8');
    expect(entry).toContain('tv.acme.notes');
    expect(entry).toContain('locales/en.json');
  }, 60_000);

  it('carries none of the packages the host provides, React least of all', async () => {
    const project = openProject(withPage());
    const out = join(dir, 'dist', 'fe');

    await buildFrontend(project, out, 'production');

    const all = emitted(out);
    expect(all).not.toContain('__SECRET_INTERNALS');
    expect(all).not.toContain('createElement');
    expect(all).not.toContain('react-dom');
    expect(all.length).toBeLessThan(5_000);
  }, 60_000);

  it('writes the whole frontend beside it as one script a native host evaluates', async () => {
    const project = openProject(withPage());
    const out = join(dir, 'dist', 'fe');

    await buildFrontend(project, out, 'production');

    const exported = evaluateNative(out);
    expect(exported).toMatchObject({
      default: { manifest: { id: 'tv.acme.notes' }, pages: [{ path: 'notes' }] },
    });
  }, 60_000);

  it('inlines the lazy page into the native script, where loading it imports nothing', async () => {
    const project = openProject(withPage());
    const out = join(dir, 'dist', 'fe');

    await buildFrontend(project, out, 'production');

    const native = readFileSync(join(out, 'native.js'), 'utf8');
    const page = PageModule.parse(await loadFirstPage(evaluateNative(out)));
    expect(page.default().slice(1)).toEqual(['first', 'second']);
    expect(native).not.toMatch(/\bimport\s*\(|\bimport\.meta\b|\brequire\(|\bdocument\b/);
  }, 60_000);

  it('leaves no let or const in the native script, which Hermes would scope per call', async () => {
    const project = openProject(withPage());
    const out = join(dir, 'dist', 'fe');

    await buildFrontend(project, out, 'development');

    expect(readFileSync(join(out, 'native.js'), 'utf8')).not.toMatch(/\b(?:let|const)\b/);
  }, 60_000);

  it('leaves the stylesheet to the web build', async () => {
    const project = openProject(withStyledPage());
    const out = join(dir, 'dist', 'fe');

    await buildFrontend(project, out, 'production');

    const sheets = readdirSync(out).filter((name) => name.endsWith('.css'));
    const native = readFileSync(join(out, 'native.js'), 'utf8');
    expect(sheets).toHaveLength(1);
    expect(native).not.toMatch(/stylesheet|\.css\b|color:/);
  }, 60_000);

  it('writes the stylesheet under the name the remote entry links', async () => {
    const project = openProject(withStyledPage());
    const out = join(dir, 'dist', 'fe');

    await buildFrontend(project, out, 'production');

    const entry = readFileSync(join(out, 'remoteEntry.js'), 'utf8');
    const href = JSON.stringify(`./${REMOTE_STYLES}`);
    expect(readFileSync(join(out, REMOTE_STYLES), 'utf8')).toContain('color');
    expect(entry).toContain(`new URL(${href}, import.meta.url)`);
  }, 60_000);

  it('builds nothing for a module that has no page', async () => {
    const project = openProject(bare());
    const out = join(dir, 'dist', 'fe');

    const built = await buildFrontend(project, out, 'production');

    expect(built).toBe(false);
    expect(existsSync(out)).toBe(false);
  });
});
