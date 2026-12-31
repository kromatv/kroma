import { mkdirSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../run';

/** The packages of one release, in the folders their build named them by, as `gh run download`
 * leaves them. */
export interface Packages {
  /** The one file of the build called `build` that ends with `ending`. */
  file(build: string, ending: string): string;
}

/** The packages downloaded to `folder`. */
export function packagesIn(folder: string): Packages {
  return {
    file: (build, ending) => {
      const names = readdirSync(join(folder, build), { recursive: true, encoding: 'utf8' });
      const name = names.find((each) => each.endsWith(ending));
      if (name === undefined) {
        throw new Error(`no ${ending} in ${join(folder, build)}`);
      }
      return join(folder, build, name);
    },
  };
}

function emptyFolder(name: string): string {
  return mkdtempSync(join(tmpdir(), `kroma-trials-${name}-`));
}

/** The server of a Synology package, unpacked: `bin`, `web` and `ffmpeg`. */
export function unpackServer(packages: Packages): string {
  const folder = emptyFolder('server');
  run('tar', ['xf', packages.file('kroma-synology-spk', '.spk'), '-C', folder]);
  const program = join(folder, 'program');
  mkdirSync(program);
  run('tar', ['xf', join(folder, 'package.tgz'), '-C', program]);
  return program;
}

/** The `res` folder of the Samsung package. */
export function unpackTizen(packages: Packages): string {
  const folder = emptyFolder('tizen');
  run('unzip', ['-qo', packages.file('kroma-tizen-tpk', '.tpk'), '-d', folder]);
  return join(folder, 'res');
}

/** The `res` folder of the LG package. */
export function unpackWebos(packages: Packages): string {
  const folder = emptyFolder('webos');
  run('ar', ['x', packages.file('kroma-webos-native-ipk', '.ipk')], folder);
  run('tar', ['xf', join(folder, 'data.tar.gz'), '-C', folder]);
  return join(folder, 'usr', 'palm', 'applications', 'tv.kroma.app', 'res');
}
