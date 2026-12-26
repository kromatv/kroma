import {
  REMOTE_ENTRY,
  REMOTE_SHARED,
  REMOTE_STYLES,
  SHARED_GLOBAL,
  SHARED_MODULES,
  sharedKey,
} from '@kromatv/module-sdk/shared';
import { type Export, init, parse } from 'es-module-lexer';
import type { Plugin, Rolldown } from 'vite';
import { KIT_FOR_BLOCKS, KIT_FOR_BLOCKS_SOURCE } from './earlier-kit';
import { modulePath, posix } from './module-path';
import { entryReads, type Reads } from './shared-reads';
import { HELPER, HELPER_FN, KIT_HELPER, KIT_HELPER_FN, rewriteShared } from './shared-rewrite';

const HELPER_SOURCE = [
  `export function ${HELPER_FN}(key) {`,
  `  const shared = globalThis[${JSON.stringify(SHARED_GLOBAL)}];`,
  '  const mod = shared && shared[key];',
  '  if (!mod) throw new Error("kroma module: the host provides no " + JSON.stringify(key) + "; this bundle only runs inside a KROMA client");',
  '  return mod;',
  '}',
].join('\n');

const KIT_HELPER_SOURCE = [
  KIT_FOR_BLOCKS_SOURCE,
  'let known;',
  `export const ${KIT_HELPER_FN} = (kit) => (known ??= ${KIT_FOR_BLOCKS}(kit));`,
].join('\n');

const HELPERS: Readonly<Record<string, string>> = {
  [`\0${HELPER}`]: HELPER_SOURCE,
  [`\0${KIT_HELPER}`]: KIT_HELPER_SOURCE,
};

const STYLES_HREF = JSON.stringify(`./${REMOTE_STYLES}`);

const LINK_STYLES = [
  '(function () {',
  `  var href = new URL(${STYLES_HREF}, import.meta.url).href;`,
  "  if (document.querySelector('link[href=\"' + href + '\"]')) return;",
  "  var link = document.createElement('link');",
  "  link.rel = 'stylesheet';",
  '  link.href = href;',
  '  document.head.appendChild(link);',
  '})();',
].join('\n');

const SCRIPT = /\.[cm]?[jt]sx?$/;

function mayImport(code: string, id: string): boolean {
  if (id.startsWith('\0') || !SCRIPT.test(modulePath(id))) {
    return false;
  }
  return code.includes('import') || code.includes('export');
}

function isDefault(exported: Export): boolean {
  return exported.type !== 'reexport-all' && exported.name === 'default';
}

function notProvided(id: string, importer = 'a module file'): string {
  return `${importer} imports '${id}', which the host does not provide. The SDK packages carry types only; a page may import ${SHARED_MODULES.join(', ')} and any @kromatv/client/<domain>.`;
}

function resolveShared(this: Rolldown.PluginContext, id: string, importer: string | undefined) {
  const helper = `\0${id}`;
  if (helper in HELPERS) {
    return helper;
  }
  const key = sharedKey(id);
  if (!key && id.startsWith('@kromatv/')) {
    this.error(notProvided(id, importer));
  }
  return key ? { id: `${HELPER}:${key}`, external: true } : null;
}

function declaration(reads: Record<string, string[]>): Rolldown.EmittedAsset {
  const source = `${JSON.stringify(reads, null, 2)}\n`;
  return { type: 'asset', fileName: REMOTE_SHARED, source };
}

function linkStyles(bundle: Rolldown.OutputBundle, remote: Rolldown.OutputChunk): void {
  if (REMOTE_STYLES in bundle) {
    remote.code = `${LINK_STYLES}\n${remote.code}`;
  }
}

/** Turns every import of a package the host provides into a read from the
 *  host's global, and writes `REMOTE_SHARED` beside the entry. */
export function sharedPlugin(entry: string): Plugin {
  const reads = new Map<string, Reads>();
  return {
    name: 'kroma-remote:shared',
    enforce: 'post',
    resolveId: resolveShared,
    load: (id) => HELPERS[id] ?? null,
    async transform(code, id) {
      if (!mayImport(code, id)) {
        return null;
      }
      const file = modulePath(id);
      await init();
      const [imports, exports] = parse(code, file);
      if (file === posix(entry) && !exports.some(isDefault)) {
        this.error(`${file}: the module entry must \`export default defineModule({ ... })\``);
      }
      const { source, taken } = rewriteShared(code, imports);
      reads.set(id, taken);
      return source && { code: source.toString(), map: source.generateMap({ hires: true }) };
    },
    generateBundle(_options, bundle) {
      const remote = bundle[REMOTE_ENTRY];
      if (remote?.type === 'chunk') {
        this.emitFile(declaration(entryReads(bundle, reads)));
        linkStyles(bundle, remote);
      }
    },
  };
}
