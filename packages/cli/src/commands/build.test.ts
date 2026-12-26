import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeProgram } from '../fake-program.fixture';
import { manifestOf, put } from '../module-files.fixture';
import { tarNames, toTar } from '../bundle/tar';
import { openProject } from '../project';
import { buildCommand, feOutDir } from './build';

let dir: string;

function libraryModule(root: string, id: string): string {
  const project = join(root, 'modules', id);
  put(join(project, 'module.json'), manifestOf({ id, name: id, library: true }));
  put(join(project, 'icon.svg'), '<svg/>');
  return project;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-build-'));
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

describe('buildCommand', () => {
  it('packs every library module under modules/ into dist/modules with its checksum', async () => {
    libraryModule(dir, 'tv.acme.b');
    libraryModule(dir, 'tv.acme.a');

    const code = await buildCommand({ dirs: [], cwd: dir });

    expect(code).toBe(0);
    for (const id of ['tv.acme.a', 'tv.acme.b']) {
      const kmod = join(dir, 'dist', 'modules', `${id}.kmod`);
      expect(existsSync(kmod)).toBe(true);
      expect(readFileSync(`${kmod}.sha256`, 'utf8')).toMatch(
        new RegExp(`^[0-9a-f]{64}  ${id}.kmod\\n$`),
      );
      const bytes = readFileSync(kmod);
      const names = tarNames(
        toTar(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)),
      );
      expect(names).toEqual(['icon.svg', 'module.json']);
    }
  });

  it('packs one given module into the directory asked for', async () => {
    const project = libraryModule(dir, 'tv.acme.solo');
    const out = join(dir, 'elsewhere');

    await buildCommand({ dirs: [project], out, cwd: dir });

    expect(existsSync(join(out, 'tv.acme.solo.kmod'))).toBe(true);
    expect(existsSync(feOutDir(openProject(project)))).toBe(false);
  });

  it.each([
    [[], [], ''],
    [['local', 'gpu'], ['--features', 'local,gpu'], ' [+local,gpu]'],
  ])('packs the component cargo built with the features %j', async (features, asked, said) => {
    const project = join(dir, 'modules', 'tv.acme.notes');
    const target = join(dir, 'target');
    put(join(project, 'module.json'), manifestOf());
    const kmod = `[package.metadata.kmod]\nfeatures = ${JSON.stringify(features)}`;
    const crate = `[package]\nname = "notes"\n${kmod}\n[[bin]]\nname = "module"\n`;
    put(join(project, 'server', 'Cargo.toml'), crate);
    put(join(target, 'wasm32-wasip2', 'release-kmod', 'module.wasm'), '\0asm');
    vi.stubEnv('KMOD_TARGET_DIR', target);
    const ran = fakeProgram(dir, 'cargo');

    await buildCommand({ dirs: [], cwd: dir });

    expect(ran()).toEqual(expect.arrayContaining(['--bin', 'module', ...asked]));
    expect(console.log).toHaveBeenCalledWith(`\ntv.acme.notes (bin module${said})`);
    expect(existsSync(join(dir, 'dist', 'modules', 'tv.acme.notes.kmod'))).toBe(true);
  });

  it('leaves an unchanged bundle alone on a second run', async () => {
    libraryModule(dir, 'tv.acme.same');
    await buildCommand({ dirs: [], cwd: dir });
    const log = vi.mocked(console.log);
    log.mockClear();

    await buildCommand({ dirs: [], cwd: dir });

    expect(log.mock.calls.some(([line]) => String(line).includes('unchanged:'))).toBe(true);
  });
});
