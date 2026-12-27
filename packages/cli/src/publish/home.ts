import type { GitHub } from './github';

const REGISTRY_BRANCH = 'kroma-registry';
const PAGES_BRANCH = 'gh-pages';
const DESCRIPTOR = 'registry.json';

/** Where a registry lives: the branch that holds its documents, the address
 *  they are read under, and the one an operator adds. */
export interface Home {
  branch: string;
  base: string;
  address: string;
  /** GitHub Pages serves the branch, which a visitor may open in a browser. */
  site: boolean;
}

/** The branch of `gh` that holds its registry, or will. */
export async function branchOf(gh: GitHub): Promise<string> {
  const [own, pages] = await Promise.all(
    [REGISTRY_BRANCH, PAGES_BRANCH].map((branch) => gh.readFile(branch, DESCRIPTOR)),
  );
  return own === null && pages !== null ? PAGES_BRANCH : REGISTRY_BRANCH;
}

async function siteOf(gh: GitHub, branch: string): Promise<string | null> {
  const pages = await gh.pages();
  const { source } = pages ?? {};
  const serves = source?.branch === branch && source.path === '/';
  return pages && serves && pages.build_type !== 'workflow'
    ? pages.html_url.replace(/\/$/, '')
    : null;
}

/** The home of the registry on `asked`, or on the branch that already holds
 *  one. A server reads the branches this command picks by itself from the
 *  repository's own address; another one goes by the address of its file. */
export async function homeOf(gh: GitHub, asked?: string): Promise<Home> {
  const branch = asked ?? (await branchOf(gh));
  const site = await siteOf(gh, branch);
  const base = site ?? `https://raw.githubusercontent.com/${gh.repo}/${branch}`;
  const known = branch === REGISTRY_BRANCH || branch === PAGES_BRANCH;
  return {
    branch,
    base,
    address: known ? `https://github.com/${gh.repo}` : `${base}/${DESCRIPTOR}`,
    site: site !== null,
  };
}
