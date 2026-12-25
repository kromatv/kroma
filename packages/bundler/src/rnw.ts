// The whole split between web and native: react-native lands on react-native-web, and a `.web.*`
// file wins over its sibling.

import { fileURLToPath } from 'node:url';
import type { UserConfig } from 'vite';

export const WEB_EXTENSIONS = [
  '.web.tsx',
  '.web.ts',
  '.web.jsx',
  '.web.js',
  '.tsx',
  '.ts',
  '.jsx',
  '.js',
  '.json',
  '.mjs',
];

// The kit's own name for its files, so no shell has to know it. The Metro half is in
// clients/expo-build/metro-workspace.js, the types in tsconfig.base.json.
const KIT_SRC = fileURLToPath(new URL('../../ui/src', import.meta.url));

/**
 * Build a shell's `resolve` block. `alias` is the shell's own path aliases
 * (e.g. `#tv`); the react-native redirect is appended last. `extraDedupe`
 * names any further single-instance package the shell needs (the web client
 * adds `react-call`, whose callables keep a module-level store).
 *
 * The redirect is an anchored RegExp on purpose: a plain string alias also
 * matches subpath imports, so `react-native/Libraries/...` would silently
 * become `react-native-web/Libraries/...` and fail with a confusing error.
 */
export function webResolve(
  alias: Record<string, string> = {},
  extraDedupe: string[] = [],
): NonNullable<UserConfig['resolve']> {
  return {
    alias: [
      ...Object.entries(alias).map(([find, replacement]) => ({ find, replacement })),
      { find: /^#ui\//, replacement: `${KIT_SRC}/` },
      { find: /^react-native$/, replacement: 'react-native-web' },
      // The same names and props as DOM <svg>, which keeps react-native-svg out of the bundles.
      // Anchored, so a deep import does not follow.
      { find: /^@tabler\/icons-react-native$/, replacement: '@tabler/icons-react' },
      // react-native-web imports the CommonJS build, whose `default` lands one level too deep when
      // Node loads it, and the server fails every request. The ESM build has no extensions, so
      // both stay in `ssr.noExternal`.
      {
        find: /^(inline-style-prefixer|css-in-js-utils)\/lib\/(.*)$/,
        replacement: '$1/es/$2',
      },
    ],
    extensions: WEB_EXTENSIONS,
    // bun installs per workspace, and two Reacts break the hooks.
    dedupe: ['react', 'react-dom', 'react-native-web', ...extraDedupe],
  };
}

// react-native-web is CommonJS with a deep tree: bundled first, a television loads fewer files.
export const RNW_OPTIMIZE_INCLUDE = ['react-native-web'];

// Follows from the aliases above: those ESM builds resolve only through Vite.
export const RNW_SSR_NO_EXTERNAL = ['react-native-web', 'inline-style-prefixer', 'css-in-js-utils'];

// Served from source: bundled first, an edit would not show until the cache is cleared.
export const KROMA_SOURCE_PACKAGES = [
  '@kromatv/ui',
  '@kromatv/core',
  '@kromatv/tv',
  '@kromatv/workbench',
  '@kromatv/spatial-nav',
];

/** The dev server's dependency pre-bundle, the same for every shell: the
 *  workspace packages served from source stay out, react-native-web goes in. */
export const RNW_OPTIMIZE_DEPS = { exclude: KROMA_SOURCE_PACKAGES, include: RNW_OPTIMIZE_INCLUDE };

// react-native-web's Animated reads `global`, which no browser defines: every animated component
// would throw when it unmounts.
export const RNW_DEFINE = { global: 'globalThis' };
