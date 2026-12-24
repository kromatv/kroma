import { vi } from 'vitest';
import type { GhAsset, GhRelease } from './release-entries';
import { requestUrl } from './request-url.fixture';

export const asset = (name: string, url = `https://dl/${name}`): GhAsset => ({
  name,
  size: 1024,
  browser_download_url: url,
});

/** The stable GitHub release that ships the Intel package `build`, such as `1.0.0-1`. */
export function releaseOf(build: string, over: Partial<GhRelease> = {}): GhRelease {
  const version = build.split('-')[0];
  return {
    tag_name: `v${version}`,
    name: `KROMA ${version}`,
    draft: false,
    prerelease: false,
    published_at: '2026-07-01T00:00:00Z',
    html_url: `https://github.com/o/r/releases/v${version}`,
    assets: [asset(`kroma-${build}-x86_64.spk`)],
    ...over,
  };
}

export function answerRelease(releases: readonly { tag_name: string }[], url: string): Response {
  const tag = /\/releases\/tags\/(.+)$/.exec(url)?.[1];
  const asked = releases.find((release) =>
    tag === undefined ? release.tag_name !== 'canary' : release.tag_name === tag,
  );
  return asked ? Response.json(asked) : new Response('', { status: 404 });
}

/** Serve `releases` as GitHub's API and nothing else, and list the URLs asked for. */
export function ghServing(releases: readonly { tag_name: string }[]): string[] {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const url = requestUrl(input);
      calls.push(url);
      const asked = new URL(url).hostname === 'api.github.com' ? releases : [];
      return Promise.resolve(answerRelease(asked, url));
    }),
  );
  return calls;
}

export function stubEdgeCache(seed: Record<string, string> = {}) {
  const store = new Map(Object.entries(seed));
  const cache = {
    match: vi.fn((key: string) => {
      const body = store.get(key);
      return Promise.resolve(body === undefined ? undefined : new Response(body));
    }),
    put: vi.fn(async (key: string, res: Response) => {
      store.set(key, await res.text());
    }),
  };
  vi.stubGlobal('caches', { default: cache });
  return { cache, store };
}
