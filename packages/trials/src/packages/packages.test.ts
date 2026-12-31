import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, expect, it, vi } from 'vitest';
import { emptyFolder } from '../programs.fixture';
import { run } from '../run';
import { packagesIn, unpackServer } from './packages';

function fileAt(...parts: readonly string[]): void {
  const file = join(...parts);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, parts.at(-1) ?? '');
}

let folder: string;

beforeEach(() => {
  folder = emptyFolder();
});

function putServerPackage(): void {
  const made = emptyFolder();
  fileAt(made, 'program', 'bin', 'kroma-server');
  fileAt(made, 'program', 'web', 'index.html');
  fileAt(made, 'program', 'ffmpeg', 'bin', 'ffmpeg');
  run('tar', ['cf', join(made, 'package.tgz'), '-C', join(made, 'program'), '.']);
  mkdirSync(join(folder, 'kroma-synology-spk'));
  const spk = join(folder, 'kroma-synology-spk', 'kroma-x86_64.spk');
  run('tar', ['cf', spk, '-C', made, 'package.tgz']);
}

it('finds the file of a build by its ending, however deep', () => {
  fileAt(folder, 'kroma-tizen-tpk', 'out', 'kroma.tpk');

  const packages = packagesIn(folder, join(folder, 'nothing'));

  expect(packages.file('kroma-tizen-tpk', '.tpk')).toMatch(/out\/kroma\.tpk$/);
  expect(() => packages.file('kroma-tizen-tpk', '.ipk')).toThrow('no .ipk in');
  expect(packages.released('kroma-tizen-tpk')).toBeUndefined();
});

it('finds the released file by the name its page gives it', () => {
  fileAt(folder, 'KROMA_0.1.40_x64-setup.exe');
  fileAt(folder, 'kroma-tizen-0.1.40.tpk');

  const { released } = packagesIn(folder, folder);

  expect(released('kroma-tizen-tpk')).toBe(join(folder, 'kroma-tizen-0.1.40.tpk'));
  expect(released('a-build-nobody-released')).toBeUndefined();
});

it('unpacks a server with the pages it brings', () => {
  putServerPackage();

  const program = unpackServer(packagesIn(folder, folder));

  expect(readFileSync(join(program, 'web', 'index.html'), 'utf8')).toBe('index.html');
  expect(existsSync(join(program, 'ffmpeg'))).toBe(true);
});

it('serves the pages it is given in their place', () => {
  putServerPackage();
  const pages = emptyFolder();
  fileAt(pages, 'new.html');
  vi.stubEnv('KROMA_TRIALS_WEB', pages);

  const program = unpackServer(packagesIn(folder, folder));

  expect(existsSync(join(program, 'web', 'new.html'))).toBe(true);
  expect(existsSync(join(program, 'web', 'index.html'))).toBe(false);
});

it('runs the server of a Mac on a Mac', () => {
  putServerPackage();
  fileAt(folder, 'server-mac', 'kroma-server-mac', 'kroma-server');
  vi.spyOn(process, 'platform', 'get').mockReturnValue('darwin');

  const program = unpackServer(packagesIn(folder, folder));

  expect(existsSync(join(program, 'ffmpeg'))).toBe(false);
  expect(existsSync(join(program, 'bin', 'kroma-server'))).toBe(true);
});
