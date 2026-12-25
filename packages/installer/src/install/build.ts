import { existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { root } from '../shared/root';
import { type LogLine, runOk } from '../shared/run';
import { wantsWeb } from '../platforms/platform';
import {
  anySource,
  type ArtifactRequest,
  availableSources,
  localArtifact,
  type PackageKind,
  resolveArtifact,
  type Source,
} from './artifact';

/** The client every native television app is built from: the Samsung `.tpk` and the LG `.ipk`. */
export const TV_NATIVE = 'clients/tv-native';

const NATIVE_BUILD_TIMEOUT_MS = 3_600_000;
const WEB_BUILD_TIMEOUT_MS = 900_000;

/** A television whose app ships native, built by `rn-tv` from {@link TV_NATIVE}, and as a web
 *  app built from its own shell. */
export interface NativeOrWebApp {
  readonly target: 'tizen' | 'webos';
  readonly maker: string;
  readonly native: PackageKind;
  readonly web: PackageKind;
  readonly webShell: string;
  readonly buildWeb: (log: LogLine) => Promise<string>;
}

export function buildable(shell: string): boolean {
  return existsSync(join(root, shell, 'package.json'));
}

export function nativeOrWebSources(app: NativeOrWebApp): Source[] {
  return anySource(
    availableSources(app.native, buildable(TV_NATIVE)),
    availableSources(app.web, buildable(app.webShell)),
  );
}

export function resolveWebApp(app: NativeOrWebApp, request: ArtifactRequest): Promise<string> {
  return resolveArtifact({ id: `${app.target}-web`, kind: app.web, build: app.buildWeb }, request);
}

/** The native app, unless the install asked for the web one or for a local package and only the
 *  web one is there. */
export function resolveNativeOrWeb(app: NativeOrWebApp, request: ArtifactRequest): Promise<string> {
  const web =
    wantsWeb(request.options) || (request.source === 'local' && !localArtifact(app.native));
  if (web) {
    return resolveWebApp(app, request);
  }
  return resolveArtifact(
    { id: app.target, kind: app.native, build: (log) => buildNativeApp(app, log) },
    request,
  );
}

export async function buildWebBundle(
  target: NativeOrWebApp['target'],
  name: string,
  log: LogLine,
): Promise<void> {
  log(`building the ${name} bundle`);
  await runOk(['bun', 'run', `build:${target}`], {
    log,
    cwd: root,
    timeoutMs: WEB_BUILD_TIMEOUT_MS,
  });
}

/** Builds the native app and answers the package it left behind. */
export async function buildNativeApp(app: NativeOrWebApp, log: LogLine): Promise<string> {
  log(`building the native ${app.maker} app`);
  await runOk(['bunx', 'rn-tv', app.target, 'package'], {
    log,
    cwd: join(root, TV_NATIVE),
    timeoutMs: NATIVE_BUILD_TIMEOUT_MS,
  });
  const built = localArtifact(app.native);
  if (!built) {
    throw new Error(`rn-tv ${app.target} package produced no ${extname(app.native.pattern)}`);
  }
  return built;
}
