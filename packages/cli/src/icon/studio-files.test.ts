import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { put } from '../module-files.fixture';
import { studioFiles } from './studio-files';

const close = vi.hoisted(() => vi.fn(() => Promise.resolve()));

vi.mock('vite', () => ({
  createServer: vi.fn(async () => ({
    listen: async () => undefined,
    resolvedUrls: { local: ['http://127.0.0.1:4142/'] },
    close,
  })),
}));

let root = '';

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'kroma-studio-files-'));
});

const at = (path: string, headers?: HeadersInit) =>
  new Request(`http://localhost:4141${path}`, { headers });

describe('the studio of the published SDK', () => {
  beforeEach(() => {
    put(join(root, 'secret.txt'), 'secret');
    put(join(root, 'studio', 'index.html'), '<html>');
    put(join(root, 'studio', 'assets', 'index.js'), 'run()');
    put(join(root, 'studio', 'tabler.json'), '{}');
  });

  it('serves its page and what the page loads', async () => {
    const { page, tabler, close: stop } = studioFiles(root);

    const [index, script] = [await page(at('/')), await page(at('/assets/index.js'))];

    expect(await index.text()).toBe('<html>');
    expect(index.headers.get('content-type')).toContain('text/html');
    expect(script.headers.get('content-type')).toContain('text/javascript');
    expect(await tabler()).toBe('{}');
    await expect(stop()).resolves.toBeUndefined();
  });

  it('serves a file it does not know the kind of as plain bytes', async () => {
    put(join(root, 'studio', 'LICENSE'), 'as it is');

    const license = await studioFiles(root).page(at('/LICENSE'));

    expect(license.headers.get('content-type')).toBe('application/octet-stream');
    expect(await license.text()).toBe('as it is');
  });

  it.each(['/nothing.js', '/assets', '/..%2fsecret.txt', '/%2e%2e/secret.txt'])(
    'finds nothing at %s',
    async (path) => {
      expect((await studioFiles(root).page(at(path))).status).toBe(404);
    },
  );
});

describe('the studio inside the repository', () => {
  it('starts Vite on the first request, once, and hands it every one', async () => {
    const fetched = vi.fn(async (_url: URL) => new Response('from vite'));
    vi.stubGlobal('fetch', fetched);
    const { page, close: stop } = studioFiles(join(root, 'cli'));

    const answers = await Promise.all([page(at('/')), page(at('/src/main.tsx?t=1'))]);
    await stop();

    expect(await answers[0].text()).toBe('from vite');
    expect(fetched.mock.calls.map(([url]) => url.href)).toEqual([
      'http://127.0.0.1:4142/',
      'http://127.0.0.1:4142/src/main.tsx?t=1',
    ]);
    expect(createServer).toHaveBeenCalledTimes(1);
    expect(createServer).toHaveBeenCalledWith(
      expect.objectContaining({ root: join(root, 'icon-studio') }),
    );
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('asks nobody but Vite, whatever the path', async () => {
    const fetched = vi.fn(async (_url: URL) => new Response('from vite'));
    vi.stubGlobal('fetch', fetched);

    await studioFiles(join(root, 'cli')).page(at('//elsewhere.test/page?a=1'));

    expect(fetched.mock.calls.map(([url]) => url.href)).toEqual([
      'http://127.0.0.1:4142//elsewhere.test/page?a=1',
    ]);
  });

  it('leaves the socket of a hot reload to Vite', async () => {
    const answer = await studioFiles(join(root, 'cli')).page(at('/', { upgrade: 'websocket' }));

    expect(answer.status).toBe(426);
  });

  it('reads the Tabler icons from their package, and stops with nothing started', async () => {
    const { tabler, close: stop } = studioFiles();

    expect(JSON.parse(await tabler())).toHaveProperty('outline.bell');
    await expect(stop()).resolves.toBeUndefined();
  });
});
