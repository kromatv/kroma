/** A site whose Worker reads the files of its other versions from a KV namespace. */
export interface KeptSite {
  /** The folder a browser is served, from the site's own. */
  build: string;
  /** How long a file outlives the last build that had it. The files of the version online must
   *  still be there when the next one goes out, so a site that rarely changes keeps them longer. */
  days: number;
}

const SITES: Readonly<Record<string, KeptSite>> = {
  'apps/kit': { build: 'dist', days: 4 },
  'apps/open': { build: 'dist', days: 60 },
  'apps/www': { build: 'dist/client', days: 2 },
};

/** What is kept of the site in a directory of the repository. */
export function keptSite(directory: string): KeptSite {
  const site = SITES[directory];
  if (!site) {
    throw new Error(`usage: bun run ci kept-files <${Object.keys(SITES).join('|')}>`);
  }
  return site;
}
