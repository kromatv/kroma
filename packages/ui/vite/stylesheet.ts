import { fileURLToPath } from 'node:url';
import { type DevEnvironment, reloadSheets } from './dev-sheets.ts';
import { claim, isServed, servedPart, servedUrl, wantsUrl } from './stylesheet-id.ts';
import { SheetSource } from './sheet-source.ts';
import type { FontDisplay } from './tokens.ts';

interface BundleFile {
  type: string;
  fileName: string;
  source?: unknown;
}

interface PluginContext {
  addWatchFile?: (id: string) => void;
}

interface FileChange {
  file: string;
  timestamp: number;
  read: () => string | Promise<string>;
}

interface PluginList {
  plugins: readonly { name: string }[];
  command?: 'serve' | 'build';
  base?: string;
}

interface CssPlugin {
  name: string;
  enforce: 'pre';
  configResolved(config: PluginList): void;
  resolveId(source: string): string | null;
  load(this: PluginContext, id: string): string | null;
  transform(this: PluginContext, code: string, id: string): { code: string; map: null } | null;
  hotUpdate(this: { environment?: DevEnvironment }, change: FileChange): Promise<[] | undefined>;
  generateBundle(options: unknown, bundle: Record<string, BundleFile>): void;
}

const NAME = 'kroma-tokens';

const TAILWIND = '@tailwindcss/vite:generate';

const OUT_OF_ORDER =
  `[kroma-ui] kromaUI() must come before tailwindcss() in the Vite plugin list. ` +
  `Tailwind resolves @import itself, so from there it swallows "@kromatv/ui/css" and ` +
  `the build ships every custom property undefined.`;

const SOURCES = [
  '../src/core/tokens/colors.ts',
  '../src/core/tokens/css-var.ts',
  '../src/core/tokens/effects.ts',
  '../src/core/tokens/layout.ts',
  '../src/core/tokens/typography.ts',
  '../src/styles/motion.ts',
  '../src/styles/page.ts',
  '../src/styles/reset.ts',
  '../src/styles/sheet.ts',
].map((path) => fileURLToPath(new URL(path, import.meta.url)));

function requireBeforeTailwind(plugins: PluginList['plugins']): void {
  const mine = plugins.findIndex((plugin) => plugin.name === NAME);
  const tailwind = plugins.findIndex((plugin) => plugin.name.startsWith(TAILWIND));
  if (tailwind !== -1 && tailwind < mine) {
    throw new Error(OUT_OF_ORDER);
  }
}

function watchSources(context: PluginContext): void {
  for (const file of SOURCES) {
    context.addWatchFile?.(file);
  }
}

const displayFor = ({ isServing }: { isServing: boolean }): FontDisplay =>
  isServing ? 'swap' : 'optional';

const claimed = (asked: string): string | null => (isServed(asked) ? asked : claim(asked));

async function sheetChange(
  source: SheetSource,
  { file, read, timestamp }: FileChange,
): Promise<'restated' | 'changed' | null> {
  if (SOURCES.includes(file)) {
    return (await source.readAgain(timestamp)) ? 'restated' : 'changed';
  }
  return (await source.namesNewStep(file, read)) ? 'changed' : null;
}

function expandAssets(
  bundle: Record<string, BundleFile>,
  source: SheetSource,
  display: FontDisplay,
): void {
  for (const file of Object.values(bundle)) {
    if (file.type !== 'asset' || !file.fileName.endsWith('.css')) {
      continue;
    }
    if (typeof file.source === 'string') {
      file.source = source.expand(file.source, display) ?? file.source;
    }
  }
}

/**
 * Serves the design system's stylesheets through either door, both spelled
 * {@link SPECIFIER}: the `@import "@kromatv/ui/css"` a stylesheet writes, and
 * the `import '@kromatv/ui/css'` a target whose entry is TypeScript writes
 * instead. `?url` on the import goes through Vite's own CSS pipeline, so a
 * `<link>` gets a hashed asset with its font `url()`s rewritten.
 *
 * The directive needs two hooks: Vite inlines nested CSS `@import`s inside its
 * own plugin, so those never reach `transform` and `generateBundle` sweeps the
 * emitted assets.
 */
export function kromaTokens(): CssPlugin {
  const expanded = new Set<string>();
  const source = new SheetSource();
  const dev = { base: '/', isServing: false };
  const track = (context: PluginContext, id: string) => {
    watchSources(context);
    expanded.add(id);
  };
  return {
    name: NAME,
    enforce: 'pre',
    configResolved({ plugins, command, base = '/' }) {
      Object.assign(dev, { base, isServing: command === 'serve' });
      requireBeforeTailwind(plugins);
    },
    resolveId: claimed,
    load(id) {
      if (!isServed(id)) {
        return null;
      }
      // On a build `?url` goes back to Vite's own CSS pipeline, which is what
      // rewrites the absolute `@font-face` src into an emitted woff2 and hands
      // back the hashed stylesheet. Answering it here would ship the build
      // machine's file paths.
      if (wantsUrl(id)) {
        return dev.isServing ? `export default ${JSON.stringify(servedUrl(dev.base, id))};` : null;
      }
      const css = source.part(servedPart(id), displayFor(dev));
      track(this, id);
      return css;
    },
    transform(code, id) {
      const css = id.includes('.css') ? source.expand(code, displayFor(dev)) : null;
      if (css === null) {
        return null;
      }
      track(this, id);
      return { code: css, map: null };
    },
    async hotUpdate(change) {
      const outcome = await sheetChange(source, change);
      if (outcome) {
        await reloadSheets(this.environment, expanded, dev.base);
      }
      return outcome === 'restated' ? [] : undefined;
    },
    generateBundle: (_options, bundle) => expandAssets(bundle, source, displayFor(dev)),
  };
}
