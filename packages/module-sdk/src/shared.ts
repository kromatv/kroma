// The contract between a host and a runtime-loaded module bundle.
//
// A module's `fe/` is built OUTSIDE the host, so the two would each carry their
// own React, their own design system and their own query cache, and a module's
// `<Text>` would render outside the host's theme context. So a module bundle
// leaves the packages listed here out, and reads them from the host at load
// time: the host fills one global before it imports `remoteEntry.js`, and the
// bundle's imports of these specifiers were rewritten at build time to read it.

/** Every import specifier a module bundle takes from the host, by exact name. */
export const SHARED_MODULES = [
  'react',
  'react/jsx-runtime',
  'react/jsx-dev-runtime',
  'react-dom',
  'react-native',
  '@kromatv/module-sdk',
  '@kromatv/ui',
  '@kromatv/ui/kit',
  '@kromatv/ui/tokens',
  '@kromatv/core',
  '@kromatv/core/react',
  '@kromatv/client',
  '@kromatv/client/query',
  '@kromatv/i18n',
  '@kromatv/i18n/react',
  '@tanstack/react-query',
  '@tanstack/react-router',
  'react-call',
] as const;

export type SharedModule = (typeof SHARED_MODULES)[number];

/** `@kromatv/client/<domain>`: one entry per domain, which nothing lists, so the
 *  host provides them by pattern and the build matches the same pattern. */
const CLIENT_DOMAIN = /^@kromatv\/client\/[a-z][a-z0-9-]*$/;

/** A kit component reached below the barrel (`@kromatv/ui/kit/atoms/button`). */
const KIT_DEEP = /^@kromatv\/ui\/kit\/.+/;

/**
 * What the host provides for an import specifier: the specifier itself when it
 * is shared, `@kromatv/ui/kit` for a deep kit import (the barrel exports every
 * component, and the host holds one copy of it), and `null` for a package the
 * bundle carries itself.
 */
export function sharedKey(specifier: string): string | null {
  if (specifier === PUBLIC_NAME) {
    return '@kromatv/module-sdk';
  }
  if ((SHARED_MODULES as readonly string[]).includes(specifier)) {
    return specifier;
  }
  if (CLIENT_DOMAIN.test(specifier)) {
    return specifier;
  }
  if (KIT_DEEP.test(specifier)) {
    return '@kromatv/ui/kit';
  }
  return null;
}

/** The published package's name, and the specifier a module written against it
 *  imports the SDK by. The host provides it as `@kromatv/module-sdk`. */
export const PUBLIC_NAME = '@kromatv/sdk';

/** The global the host fills with `{ [specifier]: module namespace }` before it
 *  imports a module's remote entry. */
export const SHARED_GLOBAL = '__KROMA_SHARED__';

/** The bundle's entry file under `fe/`, and the stylesheet beside it. */
export const REMOTE_ENTRY = 'remoteEntry.js';
export const REMOTE_STYLES = 'style.css';

/** Beside the entry, written by the build: the whole frontend as one plain
 *  script, for a host that cannot import a URL (React Native's Hermes). It holds
 *  no `import`, `export`, `import()` or `import.meta`, no stylesheet and no
 *  other chunk. The host fills `SHARED_GLOBAL` with every shared module, then
 *  evaluates it as the body of `new Function('module', 'exports', source)` and
 *  reads the `KromaModule` from `module.exports.default`. */
export const NATIVE_ENTRY = 'native.js';

/** Beside the entry, written by the build: what the entry and every chunk it
 *  imports statically read from the host as they evaluate, as
 *  `{ [specifier]: names }`. A host hands over just those before it imports the
 *  entry, and the rest when a page, slot or panel first renders. A bundle
 *  without one is handed every shared module up front. */
export const REMOTE_SHARED = 'shared.json';

/** The event a module entry served by `kroma dev` dispatches on `globalThis`
 *  when it is replaced by a newer copy of itself, with that copy's default
 *  export as `detail`. The host swaps the module it registered for it. */
export const HOT_EVENT = 'kroma:module-hot';

/** In `REMOTE_SHARED`, a read of the namespace as a whole rather than of names. */
export const WHOLE_NAMESPACE = '*';

/** Where the server serves a module's entry. Under a `revision` the module
 *  list named, every file of the bundle is immutable; without one, the entry
 *  revalidates on every load. */
export function remoteEntryUrl(baseUrl: string, id: string, revision?: string): string {
  return `${bundleUrl(baseUrl, id, revision)}/${REMOTE_ENTRY}`;
}

/** Where the server serves a module's `NATIVE_ENTRY`, beside the remote entry
 *  and under the same revision rule. */
export function nativeEntryUrl(baseUrl: string, id: string, revision?: string): string {
  return `${bundleUrl(baseUrl, id, revision)}/${NATIVE_ENTRY}`;
}

function bundleUrl(baseUrl: string, id: string, revision?: string): string {
  const pinned = revision ? `@${encodeURIComponent(revision)}` : '';
  return `${baseUrl}/modules/${encodeURIComponent(id)}${pinned}`;
}

/** Where the server serves a module's `REMOTE_SHARED`. */
export function remoteSharedUrl(baseUrl: string, id: string): string {
  return `${baseUrl}/modules/${encodeURIComponent(id)}/${REMOTE_SHARED}`;
}
