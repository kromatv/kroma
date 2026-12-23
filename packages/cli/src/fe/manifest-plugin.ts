import { dirname, relative } from 'node:path';
import { catalogLayout } from '@kromatv/i18n/vite';
import { readCatalogs } from '@kromatv/i18n-tools';
import type { Plugin } from 'vite';
import { modulePath, posix } from './module-path';

const OPTIONS_ONLY_CALL = /\bdefineModule\s*\(\s*\{/;

export interface ManifestOptions {
  /** The file whose default export is the `KromaModule`. */
  entry: string;
  manifestPath: string;
  localesDir: string;
}

function relativeImport(from: string, to: string): string {
  const rel = posix(relative(dirname(from), to));
  return rel.startsWith('.') ? rel : `./${rel}`;
}

function catalogsExpression(localesDir: string, glob: string): string {
  if (catalogLayout(localesDir) === 'flat') {
    return `import.meta.glob('${glob}', { eager: true, import: 'default' })`;
  }
  return JSON.stringify(readCatalogs({ dir: localesDir, layout: 'folder' }));
}

/** Puts `module.json` and the locale catalogs into the entry's `defineModule({ ... })` call. */
export function manifestPlugin({ entry, manifestPath, localesDir }: ManifestOptions): Plugin {
  const manifestImport = relativeImport(entry, manifestPath);
  const localesGlob = `${relativeImport(entry, localesDir)}/*.json`;
  return {
    name: 'kroma-remote:manifest',
    enforce: 'pre',
    transform(code, id) {
      if (modulePath(id) !== posix(entry) || !OPTIONS_ONLY_CALL.test(code)) {
        return null;
      }
      const locales = catalogsExpression(localesDir, localesGlob);
      const injected = `import __kromaManifest from '${manifestImport}';\n${code}`.replace(
        OPTIONS_ONLY_CALL,
        () => `defineModule({ manifest: __kromaManifest, locales: ${locales},`,
      );
      return { code: injected, map: null };
    },
  };
}
