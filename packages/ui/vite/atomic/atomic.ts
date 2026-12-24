import { sep } from 'node:path';
import { sourceRoots } from '../../bundler/index.ts';
import { oncePerSource } from '../once-per-source.ts';
import { CompileTally } from './compile-tally.ts';
import { ModuleLoader } from './module-scope.ts';
import { RuleSheet } from './sheet.ts';
import {
  type AssetNames,
  assetNames,
  type BundleAsset,
  landRules,
  type NamedAsset,
} from './token-sheet.ts';
import type { Skip } from './rewrite.ts';
import { transformModule } from './transform.ts';

const SOURCE = /\.tsx?$/;

const NOT_SHIPPED = /\.(test|spec)\.tsx?$/;

interface OutputOptions {
  assetFileNames?: AssetNames;
}

interface ResolvedConfig {
  command: 'serve' | 'build';
  build?: { watch?: unknown };
}

interface PluginContext {
  info?: (message: string) => void;
  warn?: (message: string) => void;
  environment?: { config?: { consumer?: string } };
}

export interface AtomicPlugin {
  name: string;
  enforce: 'pre';
  configResolved(config: ResolvedConfig): void;
  buildStart(): void;
  outputOptions<Options extends OutputOptions>(
    options: Options,
  ): Options & { assetFileNames: (asset: NamedAsset) => string };
  transform: {
    order: 'pre';
    handler(this: PluginContext, code: string, id: string): { code: string; map: unknown } | null;
  };
  generateBundle: {
    order: 'post';
    handler(this: PluginContext, options: unknown, bundle: Record<string, BundleAsset>): void;
  };
  buildEnd(this: PluginContext): void;
}

export interface AtomicOptions {
  repoRoot: string;
}

const fileOf = (id: string) => id.split('?')[0] ?? id;

const readsEachFileOnce = ({ command, build }: ResolvedConfig) =>
  command === 'build' && !build?.watch;

function shippedSource(repoRoot: string): (file: string) => boolean {
  const roots = sourceRoots(repoRoot).map((root) => `${root}${sep}`);
  return (file) =>
    SOURCE.test(file) &&
    !NOT_SHIPPED.test(file) &&
    !file.includes(`${sep}node_modules${sep}`) &&
    roots.some((root) => file.startsWith(root));
}

function reportSkipped(context: PluginContext, file: string, skipped: readonly Skip[]): void {
  for (const { line, reason } of skipped) {
    context.info?.(`[kroma-atomic] ${file}:${line} left to the runtime: ${reason}`);
  }
}

// A server bundle owns no stylesheet; the client's carries the rules.
function land(context: PluginContext, sheet: RuleSheet, bundle: Record<string, BundleAsset>): void {
  if (sheet.size === 0 || landRules(sheet, bundle)) {
    return;
  }
  if (context.environment?.config?.consumer !== 'server') {
    context.warn?.(
      `[kroma-atomic] ${sheet.size} compiled rules found no token stylesheet to land in: this bundle imports neither "@kromatv/ui/css" nor one of its parts, so its compiled styles paint nothing`,
    );
  }
}

/**
 * Compiles the kit's static style declarations ahead of time. In a build the
 * rules land in the token stylesheet the shell already loads; on the dev
 * server each module injects its own as it loads. Set `KROMA_ATOMIC_REPORT=1`
 * to see every declaration left to the runtime and why.
 */
export function kromaAtomic({ repoRoot }: AtomicOptions): AtomicPlugin {
  const isSource = shippedSource(repoRoot);
  const loader = new ModuleLoader({ repoRoot });
  const sheet = new RuleSheet();
  const tally = new CompileTally();
  const isReporting = process.env.KROMA_ATOMIC_REPORT === '1';
  let command: ResolvedConfig['command'] = 'build';
  const compile = (code: string, id: string) =>
    transformModule({ code, file: fileOf(id), loader, inject: command === 'serve' });
  let compileModule = compile;
  return {
    name: 'kroma-atomic',
    enforce: 'pre',
    configResolved(config) {
      command = config.command;
      compileModule = readsEachFileOnce(config) ? oncePerSource(compile) : compile;
    },
    // Per environment: a server build counts its own modules, not the client's.
    buildStart: () => tally.reset(),
    outputOptions: (options) => ({
      ...options,
      assetFileNames: assetNames(sheet, options.assetFileNames),
    }),
    // Ahead of the React Compiler, which has to see the hooks a component is
    // given, and takes a compiled style for the constant it is.
    transform: {
      order: 'pre',
      handler(code, id) {
        const file = fileOf(id);
        const out = isSource(file) ? compileModule(code, id) : null;
        if (!out) {
          return null;
        }
        sheet.add(out.rules);
        tally.add(out);
        if (isReporting) {
          reportSkipped(this, file, out.skipped);
        }
        return out.code === null ? null : { code: out.code, map: out.map };
      },
    },
    // After Vite's own CSS plugin: a bundle that keeps its CSS in one file
    // only emits it from that plugin's post-ordered hook, so an earlier look
    // finds no stylesheet at all.
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        land(this, sheet, bundle);
      },
    },
    buildEnd() {
      if (command === 'build') {
        this.info?.(tally.summary());
      }
    },
  };
}
