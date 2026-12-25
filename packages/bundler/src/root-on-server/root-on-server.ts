import type { Plugin } from 'vite';

const SCREEN = /\/src\/routes\/(?!__root\.)[^?]+\.tsx$/;
const PATH = /createFileRoute\(\s*(['"][^'"]*['"])/;

/**
 * Leaves the screens of a single-page app out of its server half. The server
 * only ever draws the empty page every address starts from, which is the root
 * route's alone: it needs to know which screens there are, not what they show.
 */
export function rootOnServer(): Plugin {
  return {
    name: 'kroma:root-on-server',
    enforce: 'pre',
    applyToEnvironment: ({ config }) => config.consumer === 'server',
    transform: {
      order: 'pre',
      filter: { id: SCREEN },
      handler(code) {
        const [, path] = PATH.exec(code) ?? [];
        return path
          ? `import { createFileRoute } from '@tanstack/react-router';\nexport const Route = createFileRoute(${path})({ loader: () => null });`
          : undefined;
      },
    },
  };
}
