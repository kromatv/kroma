import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../run';

const RELEASED: ReadonlyMap<string, RegExp> = new Map([
  ['kroma-synology-spk', /-x86_64\.spk$/],
  ['kroma-tizen-tpk', /-tizen-[\d.]+\.tpk$/],
  ['kroma-webos-native-ipk', /-webos-[\d.]+\.ipk$/],
  ['kroma-mobile-apk', /-mobile-[\d.]+\.apk$/],
  ['kroma-androidtv-apk', /-androidtv-[\d.]+\.apk$/],
  ['kroma-desktop-windows', /_x64-setup\.exe$/],
  ['kroma-desktop-macos', /_aarch64\.dmg$/],
  ['kroma-desktop-linux', /_amd64\.AppImage$/],
]);

/** The packages of one release, in the folders their build named them by, as `gh run download`
 * leaves them. */
export interface Packages {
  /** The one file of the build called `build` that ends with `ending`. */
  readonly file: (build: string, ending: string) => string;
  /** The same package as people have it today, when it is there. */
  readonly released: (build: string) => string | undefined;
}

/** The packages downloaded to `folder`, and the ones of the page of the latest release, downloaded
 * to `releasedFolder`. */
export function packagesIn(folder: string, releasedFolder: string): Packages {
  const released = existsSync(releasedFolder) ? readdirSync(releasedFolder) : [];
  return {
    released: (build) => {
      const name = released.find((each) => RELEASED.get(build)?.test(each));
      return name === undefined ? undefined : join(releasedFolder, name);
    },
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

function onAMac(packages: Packages, program: string): void {
  const server = join(program, 'bin', 'kroma-server');
  rmSync(join(program, 'ffmpeg'), { recursive: true, force: true });
  cpSync(packages.file('server-mac', 'kroma-server'), server);
  chmodSync(server, 0o755);
}

/** The app of an archive made for one of Apple's simulators, unpacked. */
export function unpackApple(packages: Packages, build: string): string {
  const folder = emptyFolder('apple');
  run('tar', ['xzf', packages.file(build, '.app.tgz'), '-C', folder]);
  return join(folder, 'KROMA.app');
}

/** The server of a Synology package, unpacked: `bin`, `web` and `ffmpeg`. A Mac runs the same
 * server built for it, with the pages of the package. `KROMA_TRIALS_WEB` names a folder of pages to
 * serve in their place, and `KROMA_TRIALS_SERVER` a server to run in place of the package's, to try
 * a change before it is merged. */
export function unpackServer(packages: Packages): string {
  const program = unpackSpk(packages.file('kroma-synology-spk', '.spk'));
  if (process.platform === 'darwin') {
    onAMac(packages, program);
  }
  const { KROMA_TRIALS_WEB: pages, KROMA_TRIALS_SERVER: server } = process.env;
  if (pages !== undefined && pages !== '') {
    rmSync(join(program, 'web'), { recursive: true, force: true });
    cpSync(pages, join(program, 'web'), { recursive: true });
  }
  if (server !== undefined && server !== '') {
    cpSync(server, join(program, 'bin', 'kroma-server'));
  }
  return program;
}

/** The server of the Synology package at `spk`, unpacked. */
export function unpackSpk(spk: string): string {
  const folder = emptyFolder('server');
  run('tar', ['xf', spk, '-C', folder]);
  const program = join(folder, 'program');
  mkdirSync(program);
  run('tar', ['xf', join(folder, 'package.tgz'), '-C', program]);
  return program;
}

/** The `res` folder of a Samsung package. */
export function unpackTizen(tpk: string): string {
  const folder = emptyFolder('tizen');
  run('unzip', ['-qo', tpk, '-d', folder]);
  return join(folder, 'res');
}

/** The `res` folder of an LG package. */
export function unpackWebos(ipk: string): string {
  const folder = emptyFolder('webos');
  run('ar', ['x', ipk], { cwd: folder });
  run('tar', ['xf', join(folder, 'data.tar.gz'), '-C', folder]);
  return join(folder, 'usr', 'palm', 'applications', 'tv.kroma.app', 'res');
}
