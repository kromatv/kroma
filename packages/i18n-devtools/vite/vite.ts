import {
  RNW_DEFINE,
  RNW_OPTIMIZE_INCLUDE,
  RNW_SSR_NO_EXTERNAL,
  webResolve,
} from '@kromatv/bundler/rnw';
import type { Plugin, UserConfig, ViteDevServer } from 'vite';
import { type Adapter, ADAPTERS, speaks } from './adapters.ts';
import { installedEditors } from './editors.ts';
import { adapterFor, injected, PANEL, panelEntry } from './injection.ts';
import { serveLingua } from './lingua.ts';
import { openFile } from './open-file.ts';
import { renderAgain } from './render-again.ts';
import { serveCatalogs } from './serve-catalogs.ts';
import { forgetMaps, type Served, sourceOf } from './where.ts';

export type { Adapter } from './adapters.ts';

const KIT = '@kromatv/ui';

const OVERLAYS = ['.tsqd-parent-container'];

interface OpenAsk {
  at: number;
  file: string;
  editor?: string;
}

export interface DevtoolsOptions {
  /** Also leave these out of the overlay, on top of anything wearing
   *  `data-kroma-devtool`: an overlay a third party renders cannot be asked to
   *  wear it. Defaults to the query tools' own container. */
  ignore?: readonly string[];
  /** The engine to inspect. Read off what the app depends on, and named only
   *  by one that depends on two. */
  adapter?: Adapter;
}

/** The i18n dev tools, for a shell's `plugins`. Dev server only. */
export function kromaI18nDevtools({ ignore = OVERLAYS, adapter }: DevtoolsOptions = {}): Plugin {
  const speaking = adapter ?? speaks(process.cwd());
  const { anchor, engine, wire, catalogs } = ADAPTERS[speaking];
  const panel = panelEntry();
  const inspector = adapterFor(panel, speaking);
  let anchored: string | null = null;
  return {
    name: 'kroma-i18n-devtools',
    apply: 'serve',
    enforce: 'pre',
    config: () => (panel && inspector ? panelConfig({ [engine]: inspector, [PANEL]: panel }) : {}),
    configureServer(server) {
      answerThePanel(server);
      server.environments.client.hot.on('kroma:i18n:refresh', () => renderAgain(server, anchored));
      if (catalogs) {
        serveCatalogs(server);
        serveLingua(server);
      }
      server.watcher.on('change', forgetMaps);
    },
    transform(code, id, options) {
      const file = id.split('?', 1).join('');
      if (!inspector || options?.ssr || !anchor.test(file)) {
        return null;
      }
      anchored = file;
      return { code: wire(code, engine) + injected(ignore, engine), map: null };
    },
  };
}

function panelConfig(shipped: Record<string, string>): UserConfig {
  return {
    define: RNW_DEFINE,
    resolve: webResolve(shipped),
    optimizeDeps: { include: RNW_OPTIMIZE_INCLUDE, exclude: [PANEL, KIT] },
    ssr: { noExternal: [...RNW_SSR_NO_EXTERNAL, KIT, PANEL] },
  };
}

function answerThePanel(server: ViteDevServer): void {
  const { hot } = server.environments.client;
  hot.on('kroma:i18n:editors', ({ at }: { at: number }, client) => {
    client.send('kroma:i18n:editors', { at, editors: installedEditors() });
  });
  hot.on('kroma:i18n:where', (ask: Served & { at: number }, client) => {
    void sourceOf(ask, server).then((found) =>
      client.send('kroma:i18n:where', { at: ask.at, line: found?.line ?? null }),
    );
  });
  hot.on('kroma:i18n:open', ({ at, file, editor = '' }: OpenAsk, client) => {
    client.send('kroma:i18n:open', { at, opened: openFile(file, editor, server) });
  });
}
