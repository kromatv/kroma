import { setTimeout as delay } from 'node:timers/promises';
import { describe, expect, it, vi } from 'vitest';
import { changedFiles } from './changed-files';
import type { Event } from './event';

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn(async () => {}) }));
vi.mock('bun', () => ({ $: vi.fn() }));

const repo = () => ({ slug: 'kromatv/kroma', token: 'token' });
const push: Event = { kind: 'push', before: 'a'.repeat(40), after: 'b'.repeat(40) };
const pullRequest: Event = {
  kind: 'pull_request',
  number: 12,
  base: 'a'.repeat(40),
  head: 'b'.repeat(40),
};

const answers = (...replies: (Response | Error)[]) => {
  const fetch = vi.fn(async () => {
    const reply = replies.shift();
    if (reply === undefined) {
      throw new Error('no more replies');
    }
    if (reply instanceof Error) {
      throw reply;
    }
    return reply;
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

const compare = (...files: string[]) =>
  Response.json({ files: files.map((filename) => ({ filename })) });

const warnings = () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  return () =>
    log.mock.calls.map(([line]) => String(line)).filter((l) => l.startsWith('::warning'));
};

describe('changedFiles', () => {
  it('gives both names of a file a pull request moved', async () => {
    const moved = { filename: 'packages/ui/new.ts', previous_filename: 'packages/ui/old.ts' };
    answers(Response.json([moved]));

    const files = await changedFiles(pullRequest, repo, 'origin/main');

    expect(files).toEqual(['packages/ui/new.ts', 'packages/ui/old.ts']);
  });

  it('leaves out a lock whose change installs nothing else than before', async () => {
    const manifest = { filename: 'packages/app/package.json' };
    const lock = {
      filename: 'bun.lock',
      patch: '@@ -1 +1 @@\n+        "@kromatv/ui": "workspace:*",',
    };
    answers(Response.json([lock, manifest]), Response.json({ files: [lock, manifest] }));

    const asked = await changedFiles(pullRequest, repo, 'origin/main');
    const pushed = await changedFiles(push, repo, 'origin/main');

    expect(asked).toEqual(['packages/app/package.json']);
    expect(pushed).toEqual(['packages/app/package.json']);
  });

  it('keeps a lock whose diff GitHub leaves out', async () => {
    answers(Response.json([{ filename: 'bun.lock' }, { filename: 'package.json' }]));

    const files = await changedFiles(pullRequest, repo, 'origin/main');

    expect(files).toEqual(['bun.lock', 'package.json']);
  });

  it('lists the files a push changed', async () => {
    const fetch = answers(compare('server/src/main.rs'));

    const files = await changedFiles(push, repo, 'origin/main');

    expect(files).toEqual(['server/src/main.rs']);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('runs every lane when a push changes as many files as GitHub lists in a comparison', async () => {
    const fetch = answers(compare(...Array.from({ length: 300 }, (_, i) => `docs/${i}.md`)));

    const files = await changedFiles(push, repo, 'origin/main');

    expect(files).toBe('all');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('lists a push of 299 files in full', async () => {
    const names = Array.from({ length: 299 }, (_, i) => `docs/${i}.md`);
    answers(compare(...names));

    const files = await changedFiles(push, repo, 'origin/main');

    expect(files).toEqual(names);
  });

  it('asks again when GitHub answers 500, and lists what the next answer holds', async () => {
    const fetch = answers(new Response('', { status: 500 }), compare('docs/ci.md'));

    const files = await changedFiles(push, repo, 'origin/main');

    expect(files).toEqual(['docs/ci.md']);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(delay).toHaveBeenCalledTimes(1);
  });

  it('asks again when the request never reaches GitHub', async () => {
    const fetch = answers(new Error('socket hang up'), compare('bun.lock'));

    const files = await changedFiles(push, repo, 'origin/main');

    expect(files).toEqual(['bun.lock']);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('opens every lane, with a warning, when GitHub keeps failing', async () => {
    const warned = warnings();
    const fetch = answers(
      new Response('', { status: 500 }),
      new Response('', { status: 502 }),
      new Response('', { status: 429 }),
      new Response('', { status: 500 }),
    );

    const files = await changedFiles(push, repo, 'origin/main');

    expect(files).toBe('all');
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(warned()).toEqual([expect.stringContaining('answered 500')]);
  });

  it('opens every lane without asking twice when GitHub refuses the request', async () => {
    const warned = warnings();
    const fetch = answers(new Response('', { status: 404 }));

    const files = await changedFiles(pullRequest, repo, 'origin/main');

    expect(files).toBe('all');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(warned()).toEqual([expect.stringContaining('answered 404')]);
  });
});
