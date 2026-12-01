import { HOT_EVENT } from '@kromatv/module-sdk/shared';
import type { Plugin } from 'vite';

const ACCEPT = [
  '',
  'if (import.meta.hot) {',
  '  import.meta.hot.accept((next) => {',
  `    if (next) globalThis.dispatchEvent(new CustomEvent(${JSON.stringify(HOT_EVENT)}, { detail: next.default }));`,
  '  });',
  '}',
  '',
].join('\n');

function sameFile(id: string, file: string): boolean {
  return (id.split('?', 1)[0] ?? id).replaceAll('\\', '/') === file;
}

/** Makes a module's entry the boundary every save under `ui/` reaches: the
 *  entry accepts its newer copy and announces it to the host as `HOT_EVENT`,
 *  which swaps the module it registered. Dev server only. */
export function hotEntry(entry: string): Plugin {
  const file = entry.replaceAll('\\', '/');
  return {
    name: 'kroma-remote:hot',
    apply: 'serve',
    transform(code, id) {
      return sameFile(id, file) ? { code: `${code}${ACCEPT}`, map: null } : null;
    },
  };
}
