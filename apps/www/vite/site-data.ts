import type { Plugin } from 'vite';

export interface SiteData<T> {
  name: string;
  read: (isBuild: boolean) => Promise<T>;
  empty: T;
  render: (data: T) => string;
  /** What is missing, and what the site shows without it in dev. */
  words: { missing: string; without: string };
}

/**
 * Serves `virtual:<name>`, read once. A build that cannot read it fails, so a
 * deploy never silently ships a page with nothing on it; dev degrades to the
 * empty value instead, so the site still runs offline.
 */
export function siteDataPlugin<T>({ name, read, empty, render, words }: SiteData<T>): Plugin {
  const virtualId = `virtual:${name}`;
  const resolvedId = `\0${virtualId}`;
  let data: Promise<T> | undefined;
  let isBuild = false;

  return {
    name,
    configResolved(config) {
      isBuild = config.command === 'build';
    },
    resolveId: (id) => (id === virtualId ? resolvedId : null),
    async load(id) {
      if (id !== resolvedId) {
        return null;
      }
      data ??= read(isBuild).catch((error: unknown) => {
        const reason = error instanceof Error ? error.message : String(error);
        if (isBuild) {
          throw new Error(`${words.missing}: ${reason}`);
        }
        this.warn(`${words.missing}, ${words.without}: ${reason}`);
        return empty;
      });
      return render(await data);
    },
  };
}
