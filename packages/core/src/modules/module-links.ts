const SPDX_ID = /^[\w.+-]+$/;
const GITHUB_REPO = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+/;

/** Where the text of a licence named by its SPDX id is, or null for one that
 *  is an expression or words of its own. */
export function licenseUrl(license: string): string | null {
  return SPDX_ID.test(license) ? `https://spdx.org/licenses/${license}.html` : null;
}

/** Where a problem with a module kept on GitHub is reported, or null when its
 *  source is elsewhere. */
export function issuesUrl(repository: string): string | null {
  const repo = GITHUB_REPO.exec(repository)?.[0];
  return repo ? `${repo.replace(/\.git$/, '')}/issues` : null;
}
