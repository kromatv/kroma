import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main } from './modules-history-command';

const { shell, repo } = await vi.hoisted(async () => {
  const { FakeShell } = await import('../shell.fixture');
  const { TempRoot } = await import('../temp-root.fixture');
  return { shell: new FakeShell(), repo: new TempRoot() };
});

vi.mock('bun', () => ({ $: shell.$ }));

const OUT = repo.at('registry/history.json');
const run = (...args: string[]) => main(['--repo', 'a/b', '--out', OUT, ...args]);
const logged = () => vi.mocked(console.log).mock.calls.flat().join('\n');
const written = () => JSON.parse(repo.read('registry/history.json'));

const releaseLine = (id: string, version: string) =>
  JSON.stringify({
    tag_name: `${id}@${version}`,
    assets: [
      {
        name: `${id}.kmod`,
        size: 42,
        browser_download_url: `https://dl.test/${id}.kmod`,
        digest: `sha256:${'ab'.repeat(32)}`,
      },
    ],
  });

const manifest = (id: string) => ({
  schema: 3,
  id,
  name: id,
  version: '0.1.0',
  engines: { server: '>=0.1.38' },
});

const contents = (value: unknown) =>
  JSON.stringify({
    encoding: 'base64',
    content: Buffer.from(JSON.stringify(value)).toString('base64'),
  });

function github(lines: string[], unreadable: string[] = []): void {
  shell.reply = ({ command }) => {
    if (command.includes('/releases?')) {
      return { stdout: `${lines.join('\n')}\n` };
    }
    const id = /modules\/([^/]+)\/module\.json/.exec(command)?.[1] ?? '';
    return unreadable.includes(id) ? { exitCode: 1 } : { stdout: contents(manifest(id)) };
  };
}

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.stubEnv('GITHUB_STEP_SUMMARY', '');
  vi.stubEnv('GH_REPO', undefined);
  vi.stubEnv('GITHUB_REPOSITORY', undefined);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 404 })),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  shell.reset();
  repo.empty();
});

describe('bun run ci modules-history', () => {
  it('builds the history from every release when none was published', async () => {
    github([releaseLine('tv.acme.notes', '0.2.0'), releaseLine('tv.acme.maps', '1.0.0')]);

    await run();

    expect(fetch).toHaveBeenCalledWith(
      'https://github.com/a/b/releases/download/modules/history.json',
      { headers: { 'user-agent': 'kroma-ci' } },
    );
    expect(shell.commands()).toEqual([
      'gh api --paginate repos/a/b/releases?per_page=100 --jq .[]|@json',
      'gh api repos/a/b/contents/modules/tv.acme.notes/module.json?ref=tv.acme.notes%400.2.0',
      'gh api repos/a/b/contents/modules/tv.acme.maps/module.json?ref=tv.acme.maps%401.0.0',
    ]);
    expect(written().modules).toMatchObject({
      'tv.acme.maps': { '1.0.0': {} },
      'tv.acme.notes': { '0.2.0': {} },
    });
    expect(logged()).toBe(
      'Version history: 2 version(s) of 2 module(s), 2 of 2 missing release(s) added this run.',
    );
  });

  it('adds nothing to a history that already holds every release', async () => {
    github([releaseLine('tv.acme.notes', '0.2.0')]);
    await run();
    const first = repo.read('registry/history.json');
    vi.mocked(fetch).mockResolvedValue(new Response(first));

    await run('--published', 'https://h.test/history.json');

    expect(fetch).toHaveBeenLastCalledWith('https://h.test/history.json', expect.anything());
    expect(written().modules).toEqual(JSON.parse(first).modules);
    expect(logged()).toContain('0 of 0 missing release(s)');
  });

  it('warns about a release whose manifest cannot be read, and keeps the others', async () => {
    const ids = Array.from({ length: 10 }, (_, i) => `tv.acme.m${i}`);
    github(
      ids.map((id) => releaseLine(id, '0.1.0')),
      ['tv.acme.m8'],
    );

    await run();

    expect(Object.keys(written().modules)).toEqual(ids.filter((id) => id !== 'tv.acme.m8'));
    expect(logged()).toContain(
      '::warning::tv.acme.m8@0.1.0: no readable module.json at the tag; left undescribed',
    );
    expect(logged()).toContain('9 of 10 missing release(s)');
  });

  it('takes the repository from the environment', async () => {
    vi.stubEnv('GITHUB_REPOSITORY', 'c/d');
    github([]);

    await main(['--out', OUT]);

    expect(shell.commands()[0]).toContain('repos/c/d/releases');
  });

  it('fails with no repository to read', async () => {
    await expect(main([])).rejects.toThrow('--repo owner/name is required');
  });

  it('fails when the published history cannot be read, instead of starting over', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 500 }));

    await expect(run()).rejects.toThrow('history.json: HTTP 500');
    expect(shell.calls).toEqual([]);
  });
});
