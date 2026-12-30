import { gzipSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';
import { type KeptFiles, keptFile } from './kept-files';

type Found = Awaited<ReturnType<KeptFiles['getWithMetadata']>>;

const NOTHING: Found = { value: null, metadata: null };

function storeOf(files: Record<string, Found>) {
  return { getWithMetadata: vi.fn(async (key: string) => files[key] ?? NOTHING) };
}

const holding = (text: string, metadata: unknown): Found => ({
  value: new Response(text).body,
  metadata,
});

it('answers with the file of another version, for good', async () => {
  const store = storeOf({ 'assets/a-1.js': holding('go()', { type: 'text/javascript' }) });

  const res = await keptFile('/assets/a-1.js', store);

  expect(res.status).toBe(200);
  expect(await res.text()).toBe('go()');
  expect(res.headers.get('content-type')).toBe('text/javascript');
  expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
});

it('unpacks a file that was kept compressed', async () => {
  const value = new Response(gzipSync('go()')).body;
  const store = storeOf({
    'assets/a-1.js': { value, metadata: { type: 'text/javascript', gzip: true } },
  });

  const res = await keptFile('/assets/a-1.js', store);

  expect(await res.text()).toBe('go()');
  expect(res.headers.has('content-encoding')).toBe(false);
});

it('never lets a browser keep the absence of a file', async () => {
  const res = await keptFile('/assets/a-1.js', storeOf({}));

  expect(res.status).toBe(404);
  expect(res.headers.get('cache-control')).toBe('no-store');
});

it('does not look for what no build writes', async () => {
  const store = storeOf({});

  expect((await keptFile('/join', store)).status).toBe(404);
  expect(store.getWithMetadata).not.toHaveBeenCalled();
});

it.each([null, {}, { type: '' }])(
  'does not serve a file of unknown type (%j)',
  async (metadata) => {
    const store = storeOf({ 'assets/a-1.js': holding('go()', metadata) });

    expect((await keptFile('/assets/a-1.js', store)).status).toBe(404);
  },
);
