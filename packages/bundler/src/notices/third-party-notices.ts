import type { Plugin, Rollup } from 'vite';
import { assetNotices } from './asset-notices.ts';
import { licenseManifest } from './license-manifest.ts';
import { type Notice, renderNotices } from './notices.ts';
import { npmNotices } from './npm-notices.ts';

export interface ThirdPartyNoticesOptions {
  title: string;
  fileName?: string;
}

/** The JSON the licenses page reads, written beside the bundle's entry. */
export const LICENSES_FILE = 'third-party-licenses.json';

interface Collected {
  packages: Notice[];
  assets: Notice[];
}

function bundledModules(bundle: Rollup.OutputBundle): string[] {
  return Object.values(bundle).flatMap((out) =>
    out.type === 'chunk' ? Object.keys(out.modules) : [],
  );
}

function ownModules(bundle: Rollup.OutputBundle): string[] {
  return bundledModules(bundle).filter((id) => !/[\\/]node_modules[\\/]/.test(id));
}

function bundledFiles(bundle: Rollup.OutputBundle): string[] {
  return Object.values(bundle).flatMap((out) =>
    out.type === 'asset' ? out.originalFileNames : [],
  );
}

function textFile(title: string, { packages, assets }: Collected): string {
  const sections = [
    renderNotices('JavaScript packages', packages),
    ...(assets.length > 0 ? [renderNotices('Files', assets)] : []),
  ];
  return `${[title, ...sections].join('\n\n\n')}\n`;
}

function jsonFile({ packages, assets }: Collected): string {
  return JSON.stringify(
    licenseManifest([
      { kind: 'npm', notices: packages },
      { kind: 'asset', notices: assets },
    ]),
  );
}

/**
 * Write THIRD-PARTY-NOTICES.txt beside the client build: every installed
 * package the bundle actually carries, in a module or in a file, and every
 * vendored file it emits or carries as a module that a `third-party.json`
 * names, each with its license text. The same packages go to
 * `third-party-licenses.json` for the licenses page.
 */
export function thirdPartyNotices(options: ThirdPartyNoticesOptions): Plugin {
  const { title, fileName = 'THIRD-PARTY-NOTICES.txt' } = options;
  return {
    name: 'kroma:third-party-notices',
    apply: 'build',
    applyToEnvironment: (environment) => environment.name === 'client',
    generateBundle(_, bundle) {
      const files = bundledFiles(bundle);
      const collected: Collected = {
        packages: npmNotices([...bundledModules(bundle), ...files]),
        assets: assetNotices([...files, ...ownModules(bundle)]),
      };
      this.emitFile({ type: 'asset', fileName, source: textFile(title, collected) });
      this.emitFile({ type: 'asset', fileName: LICENSES_FILE, source: jsonFile(collected) });
    },
  };
}
