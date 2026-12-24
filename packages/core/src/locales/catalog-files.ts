import { type Catalog, sourcesByFile } from '@kromatv/i18n';

// Written out in full and cast in place: Vite finds `import.meta.glob(...)` by
// matching the literal text, and this package keeps `vite/client` types out.
interface GlobHost {
  glob(pattern: string, options: { import: 'default' }): Record<string, () => Promise<Catalog>>;
}

/** Every catalog file and what fetches it in each language. The glob is
 * recursive, since a namespace may be split into a folder of files. */
export const sources = sourcesByFile(
  (import.meta as unknown as GlobHost).glob('./*/**/*.json', { import: 'default' }),
);
