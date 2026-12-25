import { join } from 'node:path';
import type { ArtifactRequest, PackageKind, Source } from '../../install/artifact';
import {
  buildWebBundle,
  nativeOrWebSources,
  type NativeOrWebApp,
  resolveNativeOrWeb,
  TV_NATIVE,
} from '../../install/build';
import { matchingPaths } from '../../install/matching-paths';
import { root } from '../../shared/root';
import { type LogLine, runOk } from '../../shared/run';

export const WEBOS_SHELL = 'clients/webos';
const ARES_CLI = '@webos-tools/cli';

export const WEBOS_NATIVE_PACKAGE: PackageKind = {
  globs: [`${TV_NATIVE}/webos/*.ipk`],
  pattern: 'KROMA-webos-*.ipk',
  runArtifact: 'kroma-webos-native-ipk',
};

export const WEBOS_WEB_PACKAGE: PackageKind = {
  globs: [`${WEBOS_SHELL}/out/*.ipk`, `${WEBOS_SHELL}/build/*.ipk`],
  pattern: 'tv.kroma.webos_*.ipk',
  runArtifact: 'kroma-webos-ipk',
};

const WEBOS_APP: NativeOrWebApp = {
  target: 'webos',
  maker: 'LG',
  native: WEBOS_NATIVE_PACKAGE,
  web: WEBOS_WEB_PACKAGE,
  webShell: WEBOS_SHELL,
  buildWeb: buildWebos,
};

export function webosSources(): Source[] {
  return nativeOrWebSources(WEBOS_APP);
}

export function resolveWebosArtifact(request: ArtifactRequest): Promise<string> {
  return resolveNativeOrWeb(WEBOS_APP, request);
}

async function buildWebos(log: LogLine): Promise<string> {
  await buildWebBundle('webos', 'webOS', log);

  const out = join(root, `${WEBOS_SHELL}/out`);
  const shell = join(root, `${WEBOS_SHELL}/dist`);
  await runOk(['bunx', '--package', ARES_CLI, 'ares-package', shell, '--no-minify', '-o', out], {
    log,
  });

  const [built] = matchingPaths(out, '*.ipk');
  if (!built) {
    throw new Error('ares-package produced no .ipk');
  }
  return built;
}
