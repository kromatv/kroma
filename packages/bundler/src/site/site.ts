import { fileURLToPath } from 'node:url';
import { kroma } from '@kromatv/bundler';
import { messageSubset } from '@kromatv/bundler/message-subset';
import type { Plugin, UserConfig } from 'vite';

const WORKERD_ONLY = 'cloudflare:workers';
const OUTSIDE_WORKERD = `${WORKERD_ONLY} is unavailable outside workerd`;

// The module exists only in workerd, and in `vite dev` its import puts an error over the page. One
// that throws takes the fallback the runtime has already.
const workerdBuiltins = (): Plugin => ({
  name: 'kroma:workerd-builtins-dev',
  apply: 'serve',
  resolveId: (id) => (id === WORKERD_ONLY ? `\0${WORKERD_ONLY}` : undefined),
  load: (id) =>
    id === `\0${WORKERD_ONLY}` ? `throw new Error(${JSON.stringify(OUTSIDE_WORKERD)})` : undefined,
});

export interface KromaSiteOptions {
  alias?: Record<string, string>;
  plugins?: Plugin[];
  prerender?: boolean;
  appMessages?: boolean;
}

/**
 * The Vite config every KROMA web property shares: `kroma()` with TanStack
 * Start, rooted at the config file. `appMessages` opts out of the message
 * subset, for a site that builds a catalog key at runtime.
 *
 *   export default kromaSite(import.meta.url)
 */
export function kromaSite(siteUrl: string, options: KromaSiteOptions = {}): UserConfig {
  const root = fileURLToPath(new URL('.', siteUrl));
  return {
    root,
    plugins: [
      ...(options.appMessages ? [] : [messageSubset({ roots: [`${root}src`] })]),
      kroma({
        alias: { '#site': './src', ...options.alias },
        start: options.prerender ? { prerender: { enabled: true, crawlLinks: true } } : {},
      }),
      workerdBuiltins(),
      ...(options.plugins ?? []),
    ],
  };
}
