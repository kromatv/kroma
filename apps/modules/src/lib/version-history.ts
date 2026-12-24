import {
  HISTORY_SCHEMA,
  type HistoryVersions,
  type KnownVersions,
  RegistryVersion,
} from '@kromatv/registry';
import { z } from 'zod';
import { report } from '#site/lib/log';
import { DEFAULT_REPO, type Env, githubHeaders, throughEdge } from '#site/lib/source';

const HISTORY_COPIES = {
  fresh: 'https://kroma-modules.cache/history-fresh',
  stale: 'https://kroma-modules.cache/history-stale',
  maxAge: 300,
};

const Envelope = z.object({
  schema: z.literal(HISTORY_SCHEMA),
  modules: z.record(z.string(), z.unknown()),
  releasedAt: z.record(z.string(), z.string()).catch({}),
});
const Versions = z.record(z.string(), RegistryVersion);

async function fetchUpstream(env: Env | undefined): Promise<string> {
  const repo = env?.GITHUB_REPO || DEFAULT_REPO;
  const res = await fetch(`https://github.com/${repo}/releases/download/modules/history.json`, {
    headers: githubHeaders(env),
    redirect: 'follow',
  });
  if (!res.ok) {
    throw new Error(`history.json ${res.status}`);
  }
  return res.text();
}

async function load(env: Env | undefined, waitUntil: (p: Promise<unknown>) => void) {
  try {
    return await throughEdge(HISTORY_COPIES, () => fetchUpstream(env), waitUntil);
  } catch (err) {
    report('version history unavailable', err);
    return null;
  }
}

interface PublishedVersions {
  versions: HistoryVersions;
  /** When each version was released, by `<module id>@<version>`. */
  releasedAt: Record<string, string>;
}

/**
 * Every version of `id` the release train's history describes, newest first, or
 * `undefined` when there is no history to read. Only the one module is
 * validated, so a request for one record does not pay for every other module's.
 */
export async function publishedVersions(
  env: Env | undefined,
  waitUntil: (p: Promise<unknown>) => void,
  id: string,
): Promise<PublishedVersions | undefined> {
  const body = new Response(await load(env, waitUntil));
  const envelope = Envelope.safeParse(await body.json().catch(() => undefined)).data;
  const versions = Versions.safeParse(envelope?.modules[id]).data;
  return envelope && versions ? { versions, releasedAt: envelope.releasedAt } : undefined;
}

/** The release listing's versions, each one the history describes replaced by its
 *  full record. A version only the listing knows keeps its bare artifacts. */
export function withDescriptions(
  listed: KnownVersions | undefined,
  described: HistoryVersions | undefined,
): KnownVersions | undefined {
  if (!described) {
    return listed;
  }
  return { ...listed, versions: { ...listed?.versions, ...described } };
}
