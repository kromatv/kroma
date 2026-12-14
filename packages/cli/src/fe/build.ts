import { join } from 'node:path';
import { NATIVE_ENTRY, REMOTE_ENTRY, REMOTE_STYLES } from '@kromatv/module-sdk/shared';
import { build, type InlineConfig } from 'vite';
import type { Frontend, Project } from '../project';
import { kromaRemote, type RemoteOptions } from './remote-plugin';

export type Mode = 'production' | 'development';

/** The syntax `native.js` is lowered to. Hermes, compiling a script at run
 *  time, leaves async generators off; `kromaNative` lowers block scoping. */
export const NATIVE_SYNTAX = 'es2017';

const STYLES_NAME = REMOTE_STYLES.replace(/\.css$/, '');

function assetFileName(asset: { names: readonly string[] }): string {
  return asset.names.includes(REMOTE_STYLES) ? REMOTE_STYLES : '[name]-[hash][extname]';
}

interface Job {
  root: string;
  remote: RemoteOptions;
  outDir: string;
  mode: Mode;
}

function common(job: Job): InlineConfig {
  return {
    configFile: false,
    envDir: false,
    root: job.root,
    mode: job.mode,
    logLevel: 'warn',
    clearScreen: false,
    define: { 'process.env.NODE_ENV': JSON.stringify(job.mode) },
  };
}

function webConfig(job: Job): InlineConfig {
  return {
    ...common(job),
    plugins: kromaRemote(job.remote),
    build: {
      outDir: job.outDir,
      emptyOutDir: true,
      target: 'es2022',
      minify: job.mode === 'production',
      sourcemap: job.mode === 'development',
      cssCodeSplit: false,
      lib: {
        entry: job.remote.entry,
        formats: ['es'],
        fileName: () => REMOTE_ENTRY,
        cssFileName: STYLES_NAME,
      },
      rolldownOptions: {
        output: {
          chunkFileNames: '[name]-[hash].js',
          assetFileNames: assetFileName,
        },
      },
    },
  };
}

function nativeConfig(job: Job): InlineConfig {
  return {
    ...common(job),
    plugins: kromaRemote({ ...job.remote, target: 'native' }),
    build: {
      outDir: job.outDir,
      emptyOutDir: false,
      copyPublicDir: false,
      target: NATIVE_SYNTAX,
      minify: job.mode === 'production',
      lib: {
        entry: job.remote.entry,
        formats: ['cjs'],
        fileName: () => NATIVE_ENTRY,
        cssFileName: STYLES_NAME,
      },
      rolldownOptions: { output: { codeSplitting: false, exports: 'named' } },
    },
  };
}

/** What the remote plugins read off a module that has a frontend. */
export function remoteOptions(project: Project, ui: Frontend): RemoteOptions {
  return {
    entry: ui.entry,
    manifestPath: join(project.dir, 'module.json'),
    localesDir: join(project.dir, 'locales'),
  };
}

/** Builds a module's frontend into `outDir` as `remoteEntry.js` + chunks (+
 *  `style.css`) and `native.js` beside them, or does nothing for a module
 *  without one. */
export async function buildFrontend(
  project: Project,
  outDir: string,
  mode: Mode,
): Promise<boolean> {
  const ui = project.ui;
  if (!ui) {
    return false;
  }
  const job = { root: ui.dir, remote: remoteOptions(project, ui), outDir, mode };
  await build(webConfig(job));
  await build(nativeConfig(job));
  return true;
}
