import { HOT_EVENT } from '@kromatv/module-sdk/shared';
import type { Plugin } from 'vite';
import { modulePath, posix } from './module-path';

const ACCEPT = [
  '',
  'if (import.meta.hot) {',
  '  import.meta.hot.accept((next) => {',
  `    if (next) globalThis.dispatchEvent(new CustomEvent(${JSON.stringify(HOT_EVENT)}, { detail: next.default }));`,
  '  });',
  '}',
  '',
].join('\n');

/** Makes a module's entry the boundary every save under `ui/` reaches: the
 *  entry accepts its newer copy and announces it to the host as `HOT_EVENT`,
 *  which swaps the module it registered. Dev server only. */
export function hotEntry(entry: string): Plugin {
  return {
    name: 'kroma-remote:hot',
    apply: 'serve',
    transform(code, id) {
      return modulePath(id) === posix(entry) ? { code: `${code}${ACCEPT}`, map: null } : null;
    },
  };
}
