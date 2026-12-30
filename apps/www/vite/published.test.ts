import { describe, expect, it, vi } from 'vitest';
import { publishedReleases } from './published.ts';

const API = 'https://api.github.test/repos/kromatv/kroma';

const refs = (...tags: string[]) => tags.map((tag) => ({ ref: `refs/tags/${tag}` }));

function github(tags: string[], released: string[] = tags) {
  const answers = new Map<string, unknown>([
    [`${API}/git/matching-refs/tags/v`, refs(...tags)],
    ...released.map((tag): [string, unknown] => [`${API}/releases/tags/${tag}`, { tag_name: tag }]),
  ]);
  const fetch = vi.fn(async (url: string) => {
    const answer = answers.get(url);
    return answer ? Response.json(answer) : new Response('', { status: 404 });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

const ROLLING = ['canary', 'desktop-latest', 'steamdeck-latest', 'windows-latest', 'macos-latest'];

describe('publishedReleases', () => {
  it('asks for every product release by its tag, the newest version first', async () => {
    const tags = ['v0.1.10', 'v0.1.9', 'v0.1.39'];
    github(tags, [...tags, ...ROLLING]);

    const releases = await publishedReleases(API, Infinity);

    expect(releases).toEqual([
      { tag_name: 'v0.1.39' },
      { tag_name: 'v0.1.10' },
      { tag_name: 'v0.1.9' },
      { tag_name: 'canary' },
      { tag_name: 'desktop-latest' },
      { tag_name: 'steamdeck-latest' },
      { tag_name: 'windows-latest' },
      { tag_name: 'macos-latest' },
    ]);
  });

  it('asks for no tag that is not a version of the product', async () => {
    const fetch = github(['v0.1.39', 'v0.1.40-rc.1', 'vendor-libmpv-20260809']);

    await publishedReleases(API, Infinity);

    expect(fetch.mock.calls.map(([url]) => url.slice(API.length))).toEqual([
      '/git/matching-refs/tags/v',
      '/releases/tags/v0.1.39',
      '/releases/tags/canary',
      '/releases/tags/desktop-latest',
      '/releases/tags/steamdeck-latest',
      '/releases/tags/windows-latest',
      '/releases/tags/macos-latest',
    ]);
  });

  it('stops at the number of versions asked for', async () => {
    github(['v0.1.37', 'v0.1.38', 'v0.1.39']);

    const releases = await publishedReleases(API, 2);

    expect(releases).toEqual([{ tag_name: 'v0.1.39' }, { tag_name: 'v0.1.38' }]);
  });

  it('leaves out a tag no release was published for', async () => {
    github(['v0.1.39', 'v0.1.40'], ['v0.1.39']);

    expect(await publishedReleases(API, Infinity)).toEqual([{ tag_name: 'v0.1.39' }]);
  });

  it('fails when GitHub refuses a release for another reason', async () => {
    const answers = [Response.json(refs('v0.1.39')), new Response('', { status: 403 })];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => answers.shift() ?? Response.json({})),
    );

    await expect(publishedReleases(API, Infinity)).rejects.toThrow('answered 403');
  });

  it('sends the token it was given', async () => {
    vi.stubEnv('GITHUB_TOKEN', 'a-token');
    const fetch = github(['v0.1.39']);

    await publishedReleases(API, Infinity);

    expect(fetch).toHaveBeenCalledWith(
      `${API}/releases/tags/v0.1.39`,
      expect.objectContaining({
        headers: expect.objectContaining({ authorization: 'Bearer a-token' }),
      }),
    );
  });
});
