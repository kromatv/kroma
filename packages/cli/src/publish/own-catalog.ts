import type { Catalog } from '../bundle/catalog';
import { publishedCatalog } from './documents';
import { restGitHub } from './github';
import { branchOf } from './home';
import { resolveRepo, resolveToken } from './origin';

/** What the registry of the repository `cwd` is in lists now, as `kroma publish`
 *  left it. Empty before the first one. */
export async function ownCatalog(cwd: string): Promise<Catalog> {
  const repo = await resolveRepo(undefined, cwd);
  const gh = restGitHub({ repo, token: await resolveToken(cwd) });
  return publishedCatalog(gh, await branchOf(gh));
}
