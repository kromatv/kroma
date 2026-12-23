import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import type { Adapter } from './adapters.ts';

export const PANEL = '@kromatv/i18n-devtools';

/**
 * The panel's own entry, or null where it is not installed.
 *
 * The injection lands in @kromatv/i18n, which does not depend on the panel: only
 * a shell does. So the bare specifier is resolved here, against the shell that
 * loaded this plugin, and handed to Vite as an alias.
 */
export function panelEntry(): string | null {
  for (const from of [`${process.cwd()}/`, import.meta.url]) {
    try {
      return createRequire(from).resolve(PANEL);
    } catch {}
  }
  const sibling = fileURLToPath(new URL('../src/index.ts', import.meta.url));
  return existsSync(sibling) ? sibling : null;
}

/**
 * The adapter for an engine, found beside the panel it ships with. A missing one
 * is an engine these tools cannot inspect, which is a reason to stay out of the
 * way rather than to break the app that loaded them.
 */
export function adapterFor(entry: string | null, speaking: Adapter): string | null {
  if (!entry) {
    return null;
  }
  const at = entry.replace(/index\.ts$/, `engine/${speaking}/${speaking}.ts`);
  return existsSync(at) ? at : null;
}

/** What the anchor module gains: the tools, mounted once and disposed of on a hot reload. */
export function injected(ignore: readonly string[], engine: string): string {
  return `
import { mount as __kromaI18nDevtools } from '@kromatv/i18n-devtools';
import { engine as __kromaI18nEngine } from '${engine}';
const __kromaI18nDevtoolsStop = __kromaI18nDevtools({
  ...${JSON.stringify({ ignore })},
  hot: import.meta.hot,
  engine: __kromaI18nEngine,
});
if (import.meta.hot) import.meta.hot.dispose(__kromaI18nDevtoolsStop);
`;
}
