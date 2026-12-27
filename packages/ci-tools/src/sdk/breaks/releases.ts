import { z } from 'zod';
import type { Fetch } from '../../json-call';
import { SDK } from '../manifest';
import { isAfter } from './notes';

const REGISTRY = 'https://registry.npmjs.org';
const RELEASE = /^\d+\.\d+\.\d+$/;

const Published = z.object({ versions: z.record(z.string(), z.unknown()) });

/** The releases of the SDK on npm, canaries left out. */
export async function releasesOnNpm(fetcher: Fetch): Promise<string[]> {
  const answer = await fetcher(`${REGISTRY}/${SDK.replaceAll('/', '%2f')}`, {
    headers: { accept: 'application/vnd.npm.install-v1+json' },
  });
  if (!answer.ok) {
    throw new Error(`${REGISTRY} answered ${answer.status} for ${SDK}`);
  }
  const { versions } = Published.parse(await answer.json());
  return Object.keys(versions).filter((version) => RELEASE.test(version));
}

/** The branch a workflow's change goes to: a pull request's base, or the branch
 *  that was pushed. */
export function targetBranch(env: Record<string, string | undefined>): string {
  return env.GITHUB_BASE_REF || env.GITHUB_REF_NAME || 'main';
}

/** The `X.Y` a branch such as `release/0.2` prepares hotfixes for. */
export function hotfixLine(ref: string): string | undefined {
  return /^release\/(\d+\.\d+)$/.exec(ref)?.[1];
}

/** The newest of `releases`, or the newest of one `X.Y` line. */
export function newestOf(releases: readonly string[], line?: string): string {
  const candidates = releases.filter(
    (version) => line === undefined || version.startsWith(`${line}.`),
  );
  const newest = candidates.reduce<string | undefined>(
    (best, version) => (best === undefined || isAfter(version, best) ? version : best),
    undefined,
  );
  if (newest === undefined) {
    throw new Error(['npm has no release of', SDK, line].filter(Boolean).join(' '));
  }
  return newest;
}
