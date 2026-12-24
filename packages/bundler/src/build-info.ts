import { type BuildInfo as CollectedBuildInfo, collectBuildInfo } from '@kromatv/build-info';
import type { Plugin } from 'vite';

/**
 * Build metadata as the browser sees it. Unlike `@kromatv/build-info`, git's
 * absent fields are `'unknown'` rather than `null`, because this is displayed.
 */
export interface BuildInfo {
  version: string;
  build: number | null;
  commit: string;
  commitFull: string;
  branch: string;
  dirty: boolean;
  buildDate: string;
  repository: string | null;
}

const collected = new Map<string, CollectedBuildInfo>();

/** The build metadata of the client at `root`, collected once for the process:
 *  git takes a second to say whether a tree this size is clean. */
export function builtFrom(root: string): CollectedBuildInfo {
  const info = collected.get(root) ?? collectBuildInfo(root);
  collected.set(root, info);
  return info;
}

/**
 * Serves `virtual:build-info`, a module with no on-disk file. The version is
 * read and git runs in the config's root, the client being built, so the
 * answer does not depend on the directory the build was launched from.
 */
export function buildInfoPlugin(): Plugin {
  const virtualId = 'virtual:build-info';
  const resolvedId = `\0${virtualId}`;
  let code = '';
  return {
    name: 'kroma-build-info',
    configResolved(config) {
      const built = builtFrom(config.root);
      const info: BuildInfo = {
        ...built,
        commit: built.commit ?? 'unknown',
        commitFull: built.commitFull ?? 'unknown',
        branch: built.branch ?? 'unknown',
      };
      const json = JSON.stringify(info);
      const names = 'version, build, commit, commitFull, branch, dirty, buildDate, repository';
      code = `export default ${json};\nexport const { ${names} } = ${json};\n`;
    },
    resolveId: (source) => (source === virtualId ? resolvedId : null),
    load: (id) => (id === resolvedId ? code : null),
  };
}
