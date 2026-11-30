import { join, relative } from 'node:path';
import { sharedKey } from '@kromatv/module-sdk/shared';
import { createServer, type InlineConfig, type Rolldown, searchForWorkspaceRoot } from 'vite';
import type { Frontend, Project } from '../project';
import { hotEntry } from './hot-entry';
import { kromaRemote, type RemoteOptions } from './remote-plugin';

const HOST_PROVIDED: Rolldown.Plugin = {
  name: 'kroma-remote:host-provided',
  resolveId: (id) => (sharedKey(id) ? { id, external: true } : null),
};

const LOOPBACK_ORIGIN = /^https?:\/\/(?:(?:[^:]+\.)?localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/;

/** A module's `ui/` served by Vite, and the URL of its entry there. */
export interface UiServer {
  entry: string;
  close: () => Promise<void>;
}

function remoteOptions(project: Project, ui: Frontend): RemoteOptions {
  return {
    entry: ui.entry,
    manifestPath: join(project.dir, 'module.json'),
    localesDir: join(project.dir, 'locales'),
  };
}

/** The Vite config `kroma dev` serves a module's frontend with: the same
 *  shared-module rewrite as `kroma build`, the production JSX runtime the host
 *  provides, and cross-origin reads allowed for the page on `pageOrigin` and
 *  for any loopback page. */
export function uiServerConfig(project: Project, ui: Frontend, pageOrigin: string): InlineConfig {
  return {
    configFile: false,
    envDir: false,
    root: ui.dir,
    mode: 'development',
    logLevel: 'info',
    clearScreen: false,
    appType: 'custom',
    define: { 'process.env.NODE_ENV': JSON.stringify('development') },
    oxc: { jsx: { runtime: 'automatic', development: false } },
    plugins: [...kromaRemote(remoteOptions(project, ui)), hotEntry(ui.entry)],
    optimizeDeps: {
      entries: [relative(ui.dir, ui.entry)],
      rolldownOptions: { plugins: [HOST_PROVIDED] },
    },
    server: {
      host: '127.0.0.1',
      port: 0,
      cors: { origin: [LOOPBACK_ORIGIN, new URL(pageOrigin).origin] },
      fs: { allow: [project.dir, searchForWorkspaceRoot(ui.dir)] },
    },
  };
}

/** Serves a module's `ui/` for the web client to load in place of the
 *  installed bundle, or `null` for a module without a frontend. */
export async function serveUi(project: Project, pageOrigin: string): Promise<UiServer | null> {
  const ui = project.ui;
  if (!ui) {
    return null;
  }
  const vite = await createServer(uiServerConfig(project, ui, pageOrigin));
  await vite.listen();
  const base = vite.resolvedUrls?.local[0];
  if (!base) {
    await vite.close();
    throw new Error('the UI dev server did not report an address');
  }
  return { entry: new URL(relative(ui.dir, ui.entry), base).href, close: () => vite.close() };
}
