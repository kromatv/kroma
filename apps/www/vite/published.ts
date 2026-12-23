import { z } from 'zod';
import { ROLLING_TAG } from '../src/lib/channels.ts';
import { compareVersions } from '../src/lib/releases.ts';
import { fetchBody, Permanent } from './fetch-body.ts';

const TIMEOUT_MS = 30_000;
const MAX_BYTES = 16 * 1024 * 1024;

const PRODUCT_REF = /^refs\/tags\/v(\d+\.\d+\.\d+)$/;

const Refs = z.array(z.object({ ref: z.string() }));

// Anonymous GitHub allows sixty requests an hour per IP, which CI runners
// share. Without a token a build can fail on someone else's traffic.
function headers(): HeadersInit {
  const token = process.env.GITHUB_TOKEN;
  return {
    accept: 'application/vnd.github+json',
    'user-agent': 'kroma-site-build',
    'x-github-api-version': '2022-11-28',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
}

async function ask(url: string): Promise<unknown> {
  const body = await fetchBody(url, {
    headers: headers(),
    timeoutMs: TIMEOUT_MS,
    maxBytes: MAX_BYTES,
  });
  return JSON.parse(body);
}

async function productTags(api: string): Promise<string[]> {
  const refs = Refs.parse(await ask(`${api}/git/matching-refs/tags/v`));
  return refs
    .flatMap(({ ref }) => PRODUCT_REF.exec(ref)?.[1] ?? [])
    .sort((a, b) => compareVersions(b, a))
    .map((version) => `v${version}`);
}

async function releaseAt(api: string, tag: string): Promise<unknown[]> {
  try {
    return [await ask(`${api}/releases/tags/${tag}`)];
  } catch (err) {
    if (err instanceof Permanent && err.status === 404) {
      return [];
    }
    throw err;
  }
}

/**
 * The product's releases, newest first and at most `count` of them, then the
 * two rolling ones, as GitHub describes them. Each is asked for by its tag:
 * every module version is a release too, and in the list they push the
 * product's past any number of pages.
 */
export async function publishedReleases(api: string, count: number): Promise<unknown[]> {
  const tags = await productTags(api);
  const wanted = [...tags.slice(0, count), ...Object.values(ROLLING_TAG)];
  const found = await Promise.all(wanted.map((tag) => releaseAt(api, tag)));
  return found.flat();
}
