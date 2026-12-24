import type { Env } from '#site/lib/source';
import { publishedVersions } from '#site/lib/version-history';

export interface VersionRow {
  version: string;
  /** The release tag holding this version's bundle: `<module-id>@<version>`. */
  tag: string;
  publishedAt: string | undefined;
  /** The bundle and its size, when one bundle fits every platform. */
  url: string | undefined;
  size: number | undefined;
}

/** Every released version of `id`, newest first. Empty when the history cannot
 *  be read. */
export async function moduleHistory(
  env: Env,
  waitUntil: (p: Promise<unknown>) => void,
  id: string,
): Promise<VersionRow[]> {
  const published = await publishedVersions(env, waitUntil, id);
  if (!published) {
    return [];
  }
  const { versions, releasedAt } = published;
  return Object.entries(versions).map(([version, { artifacts }]) => {
    const tag = `${id}@${version}`;
    const bundle = artifacts.length === 1 ? artifacts[0] : undefined;
    return { version, tag, publishedAt: releasedAt[tag], url: bundle?.url, size: bundle?.size };
  });
}
