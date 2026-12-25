// For scripts outside the module graph: a service worker, a Tizen background service.

import { type BuildOptions, build } from 'esbuild';
import type { Plugin } from 'vite';

export interface StandaloneScriptOptions {
  entry: string;
  outfile: string;
  esbuild?: BuildOptions;
}

/**
 * The options the plugin bundles with, exported so a test can compile the same
 * artefact the build ships rather than a second guess at it.
 */
export function standaloneOptions({ entry, outfile, esbuild = {} }: StandaloneScriptOptions) {
  return {
    entryPoints: [entry],
    outfile,
    bundle: true,
    format: 'iife',
    minify: true,
    // It would be the only file in the output that gives its source away.
    sourcemap: false,
    legalComments: 'none',
    ...esbuild,
  } satisfies BuildOptions;
}

/**
 * Emit a script that nothing imports, as part of the normal build.
 *
 * The point is that there is no separate command to forget: `dev` and `build`
 * both produce it, and in dev an edit to the source rebuilds it rather than
 * needing a server restart. It writes into `public/`, which the dev server
 * serves and the build copies, so the output is a build artefact: git-ignore
 * it, and edit the source.
 */
export function standaloneScript(options: StandaloneScriptOptions): Plugin {
  const run = () => build(standaloneOptions(options));

  return {
    name: `kroma:standalone-script:${options.outfile.split(/[/\\]/).pop()}`,
    // `buildStart` runs once per environment, and the server's pass would bundle it again.
    applyToEnvironment: (env) => env.name === 'client',
    async buildStart() {
      await run();
    },
    configureServer(server) {
      // Vite does not watch a file outside its root.
      server.watcher.add(options.entry);
      server.watcher.on('change', (file) => {
        if (file !== options.entry) {
          return;
        }
        run().catch((err: unknown) => server.config.logger.error(String(err)));
      });
    },
  };
}
