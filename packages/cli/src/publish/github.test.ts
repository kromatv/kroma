import { describe, expect, it, vi } from 'vitest';
import { restGitHub } from './github';

interface Sent {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

function server(answer: (url: string, method: string) => Response) {
  const sent: Sent[] = [];
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    const method = init.method ?? 'GET';
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
    sent.push({ url, method, headers: Object(init.headers), body });
    return answer(url, method);
  });
  return { sent, fetcher };
}

const release = { id: 7, html_url: 'https://github.com/acme/x/releases/7', assets: [] };

describe('restGitHub', () => {
  it('reads a release by its tag and signs the request with the token', async () => {
    const { sent, fetcher } = server(() => Response.json(release));

    const found = await restGitHub({ repo: 'acme/x', token: 't0k', fetcher }).release('a.b@1.0.0');

    expect(found).toEqual(release);
    expect(sent[0]?.url).toBe('https://api.github.com/repos/acme/x/releases/tags/a.b%401.0.0');
    expect(sent[0]?.headers.authorization).toBe('Bearer t0k');
  });

  it('reads a missing release as null', async () => {
    const { fetcher } = server(() => new Response('', { status: 404 }));

    expect(await restGitHub({ repo: 'acme/x', fetcher }).release('a.b@1.0.0')).toBeNull();
  });

  it('says what GitHub refused and why', async () => {
    const { fetcher } = server(() =>
      Response.json({ message: 'Bad credentials' }, { status: 401 }),
    );

    await expect(
      restGitHub({ repo: 'acme/x', fetcher }).createRelease('a.b@1.0.0', 'A', ''),
    ).rejects.toThrow('HTTP 401: Bad credentials');
  });

  it('uploads an asset as raw bytes to the uploads host', async () => {
    const { sent, fetcher } = server(() => Response.json({}));
    const bytes = new Uint8Array([1, 2, 3]);

    await restGitHub({ repo: 'acme/x', fetcher }).upload(release, { name: 'a.b.kmod', bytes });

    expect(sent[0]).toMatchObject({
      method: 'POST',
      url: 'https://uploads.github.com/repos/acme/x/releases/7/assets?name=a.b.kmod',
      body: bytes,
    });
    expect(sent[0]?.headers['content-type']).toBe('application/octet-stream');
  });

  it('commits onto the branch head and moves the branch to the new commit', async () => {
    const { sent, fetcher } = server((url, method) => {
      if (url.endsWith('/git/ref/heads/gh-pages')) {
        return Response.json({ object: { sha: 'head' } });
      }
      if (url.endsWith('/git/commits/head')) {
        return Response.json({ sha: 'head', tree: { sha: 'tree0' } });
      }
      return Response.json({ sha: method === 'POST' && url.endsWith('/trees') ? 'tree1' : 'c1' });
    });

    const sha = await restGitHub({ repo: 'acme/x', fetcher }).commit({
      branch: 'gh-pages',
      files: new Map([['registry.json', '{}\n']]),
      message: 'Publish',
    });

    expect(sha).toBe('c1');
    expect(
      sent.map((s) => `${s.method} ${s.url.replace('https://api.github.com/repos/acme/x', '')}`),
    ).toEqual([
      'GET /git/ref/heads/gh-pages',
      'GET /git/commits/head',
      'POST /git/trees',
      'POST /git/commits',
      'PATCH /git/refs/heads/gh-pages',
    ]);
    expect(sent[2]?.body).toEqual({
      base_tree: 'tree0',
      tree: [{ path: 'registry.json', mode: '100644', type: 'blob', content: '{}\n' }],
    });
    expect(sent[3]?.body).toEqual({ message: 'Publish', tree: 'tree1', parents: ['head'] });
  });

  it('creates the branch with a first commit of its own when it does not exist', async () => {
    const { sent, fetcher } = server((url) =>
      url.includes('/git/ref/') ? new Response('', { status: 404 }) : Response.json({ sha: 'c1' }),
    );

    await restGitHub({ repo: 'acme/x', fetcher }).commit({
      branch: 'gh-pages',
      files: new Map([['registry.json', '{}\n']]),
      message: 'Publish',
    });

    expect(sent[2]?.body).toMatchObject({ parents: [] });
    expect(sent[3]).toMatchObject({
      method: 'POST',
      url: 'https://api.github.com/repos/acme/x/git/refs',
      body: { ref: 'refs/heads/gh-pages', sha: 'c1' },
    });
  });

  it('reads a file of a branch raw, and a missing one as null', async () => {
    const { sent, fetcher } = server((url) =>
      url.includes('catalog.json')
        ? new Response('{"schema":2}')
        : new Response('', { status: 404 }),
    );
    const gh = restGitHub({ repo: 'acme/x', fetcher });

    const found = [
      await gh.readFile('gh-pages', 'catalog.json'),
      await gh.readFile('gh-pages', 'm/a.json'),
    ];

    expect(found).toEqual(['{"schema":2}', null]);
    expect(sent[0]?.headers.accept).toBe('application/vnd.github.raw+json');
  });

  it('turns Pages on from the root of the branch', async () => {
    const site = {
      html_url: 'https://acme.github.io/x/',
      source: { branch: 'gh-pages', path: '/' },
    };
    const { sent, fetcher } = server(() => Response.json(site));

    await restGitHub({ repo: 'acme/x', fetcher }).enablePages('gh-pages');

    expect(sent[0]).toMatchObject({
      method: 'POST',
      url: 'https://api.github.com/repos/acme/x/pages',
      body: { build_type: 'legacy', source: { branch: 'gh-pages', path: '/' } },
    });
  });

  it('downloads an asset as bytes through the API', async () => {
    const { sent, fetcher } = server(() => new Response(new Uint8Array([9, 8])));
    const asset = { id: 1, name: 'a.kmod', url: 'https://api.github.com/assets/1' };

    const bytes = await restGitHub({ repo: 'acme/x', fetcher }).download(asset);

    expect([...bytes]).toEqual([9, 8]);
    expect(sent[0]?.headers.accept).toBe('application/octet-stream');
  });

  it('reads a repository with no Pages site as null', async () => {
    const { fetcher } = server(() => new Response('', { status: 404 }));

    expect(await restGitHub({ repo: 'acme/x', fetcher }).pages()).toBeNull();
  });
});
