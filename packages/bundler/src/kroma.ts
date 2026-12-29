import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { productVersion } from '@kromatv/build-info';
import { bootParts, type OpenAhead } from '@kromatv/bundler/boot-parts';
import { bootScript as bootScriptLimit } from '@kromatv/bundler/boot-script';
import { buildInfoPlugin, builtFrom } from '@kromatv/bundler/build-info';
import { depsWithoutMaps } from '@kromatv/bundler/deps-without-maps';
import { directImports } from '@kromatv/bundler/direct-imports';
import { exitAfterBuild } from '@kromatv/bundler/exit-after-build';
import { finishBuild } from '@kromatv/bundler/finish-build';
import { kromaMdx } from '@kromatv/bundler/mdx';
import { reactCompiler } from '@kromatv/bundler/react-compiler';
import { rootOnServer } from '@kromatv/bundler/root-on-server';
import {
  KROMA_SOURCE_PACKAGES,
  RNW_DEFINE,
  RNW_OPTIMIZE_DEPS,
  RNW_SSR_NO_EXTERNAL,
  webResolve,
} from '@kromatv/bundler/rnw';
import { kromaCatalogs } from '@kromatv/core/vite';
import { kromaI18nDevtools } from '@kromatv/i18n-devtools/vite';
import { kromaUI } from '@kromatv/ui/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import type { Plugin, PluginOption } from 'vite';

const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url));

export interface KromaOptions {
  /** Import aliases. A relative path resolves against the config's root:
   *  `{ '#web': './src' }`. Listed order is match order. */
  alias?: Record<string, string>;
  /** Packages to resolve to one copy, beyond React and react-native-web. */
  dedupe?: string[];
  /** Compile the kit's `.docs.mdx`, for a shell that mounts the workbench. */
  mdx?: boolean;
  /** TanStack Start, placed before React as it requires. Once its prerender
   *  has finished, every page preloads its entry script at high priority and
   *  the build exits. With `spa`, the script starts a part at a time. */
  start?: Parameters<typeof tanstackStart>[0];
  /** With `spa`: the pages to ask for before the app has loaded, and the script
   *  that decides to. */
  ahead?: OpenAhead;
  /** With `start`: write a `.br` and a `.gz` beside the client's built assets,
   *  for a server that serves them precompressed. Off by default, because a
   *  CDN compresses on its own. */
  precompress?: boolean;
  /** The most messages the client build may fetch before its first screen. A
   *  build past it fails, naming each catalog file and the imports behind it. */
  bootMessages?: number;
  /** The most kilobytes of minified script the client build may load before its
   *  first screen. A build past it fails, naming the heaviest packages in it. */
  bootScript?: number;
}

function buildDefine(dir: string): Record<string, string> {
  const info = { ...builtFrom(dir), version: productVersion(REPO_ROOT) ?? 'dev' };
  return {
    __KROMA_VERSION__: JSON.stringify(info.version),
    __KROMA_BUILD__: JSON.stringify(info),
  };
}

function shell({ alias = {}, dedupe }: KromaOptions): Plugin {
  return {
    name: 'kroma:shell',
    config(user) {
      const root = resolve(user.root ?? '.');
      const absolute = Object.fromEntries(
        Object.entries(alias).map(([find, to]) => [find, resolve(root, to)]),
      );
      return {
        define: { ...RNW_DEFINE, ...buildDefine(root) },
        resolve: webResolve(absolute, dedupe),
        // The kit ships TypeScript, and the aliases lead to two ESM builds Node cannot resolve.
        ssr: { noExternal: [...KROMA_SOURCE_PACKAGES, ...RNW_SSR_NO_EXTERNAL] },
        optimizeDeps: RNW_OPTIMIZE_DEPS,
        server: { fs: { allow: [REPO_ROOT] } },
        // The first page runs the whole app on the server too, a file at a time:
        // have each one's imports ready by then.
        environments: { ssr: { dev: { preTransformRequests: true } } },
      };
    },
  };
}

function startOf({ start, ahead, precompress = false }: KromaOptions): PluginOption[] {
  if (!start) {
    return [];
  }
  const isSpa = start.spa?.enabled;
  return [
    isSpa ? rootOnServer() : [],
    tanstackStart(start),
    isSpa ? bootParts({ ahead }) : [],
    finishBuild({ precompress }),
    exitAfterBuild(),
  ];
}

/**
 * Everything a KROMA shell takes from the workspace, as one plugin entry: the
 * config every shell shares (react-native-web resolution, the build identity,
 * SSR externals, the dependency pre-bundle), the dev server's dependency maps
 * stripped, the message catalogs found, typed and bundled per screen, the
 * design system's tokens, icons and fonts, the i18n dev tools, and React with
 * the compiler's auto-memoisation. A shell's own config adds only what is its
 * own.
 */
export function kroma(options: KromaOptions = {}): PluginOption[] {
  const { mdx = false, bootMessages, bootScript } = options;
  return [
    shell(options),
    depsWithoutMaps(),
    buildInfoPlugin(),
    kromaCatalogs({ boot: bootMessages }),
    kromaUI({ repoRoot: REPO_ROOT }),
    kromaI18nDevtools(),
    mdx ? kromaMdx() : [],
    startOf(options),
    reactCompiler(),
    react(),
    directImports(),
    bootScript === undefined ? [] : bootScriptLimit({ kilobytes: bootScript }),
  ];
}
