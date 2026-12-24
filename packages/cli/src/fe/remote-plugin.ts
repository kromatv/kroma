import { dirname } from 'node:path';
import { kromaBoundStyles } from '@kromatv/ui/vite/bound-styles';
import type { Plugin } from 'vite';
import { type ManifestOptions, manifestPlugin } from './manifest-plugin';
import { kromaNative } from './native-plugin';
import { sharedPlugin } from './shared-plugin';

/** Who loads a build: the web client by `import()`, or a native host by
 *  evaluating one script. */
export type FrontendTarget = 'web' | 'native';

export interface RemoteOptions extends ManifestOptions {
  target?: FrontendTarget;
}

/**
 * The build half of the host contract: the plugins `kroma build` runs a module
 * frontend through. The first injects `module.json` and the locale catalogs into
 * the `defineModule({ ... })` call the way the compiled-in tier did: a glob over
 * `locales/<code>.json`, or one catalog per code merged here where the module
 * keeps a folder per language. The second
 * rewrites every import of a package the host provides into a read from the
 * host's global, so the bundle carries none of them and one React, one design
 * system and one query cache live on the page, and writes `REMOTE_SHARED`
 * beside the entry: the part of that global the entry reads as it loads. The
 * third binds the styles a component reads to the host's styling root. A
 * `native` target adds `kromaNative`, and its build writes neither that file
 * nor the stylesheet link, which belong to the remote entry.
 */
export function kromaRemote(options: RemoteOptions): Plugin[] {
  const native = options.target === 'native' ? [kromaNative()] : [];
  const styles = kromaBoundStyles({ repoRoot: dirname(options.manifestPath) });
  return [manifestPlugin(options), sharedPlugin(options.entry), styles, ...native];
}
