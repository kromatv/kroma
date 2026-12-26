import { ModuleAbout } from '@kromatv/client/modules';

type Declared = object | undefined;

const SPDX_ID = /^[\w.+-]+$/;
const GITHUB_REPO = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+/;

/** Who made a module, its licence and where its source is: as the manifest the
 *  server holds says, else as the catalog's row does, each on its own. */
export function aboutOf(installed: Declared, entry: Declared): ModuleAbout {
  const held = ModuleAbout.parse(installed ?? {});
  const listed = ModuleAbout.parse(entry ?? {});
  return {
    author: held.author ?? listed.author,
    license: held.license ?? listed.license,
    repository: held.repository ?? listed.repository,
    homepage: held.homepage ?? listed.homepage,
    category: held.category ?? listed.category,
  };
}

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
