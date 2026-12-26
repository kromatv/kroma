import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MODULE_SCHEMA_VERSION } from '@kromatv/registry';
import { describe, expect, it, vi } from 'vitest';
import { packLibrary } from '../module-files.fixture';
import { registryApp, serveCommand } from './serve';

const MANIFEST = {
  schemaVersion: MODULE_SCHEMA_VERSION,
  id: 'com.acme.demo',
  name: 'Demo',
  version: '1.2.0',
  engines: { server: '>=0.1.0' },
  library: true,
};

const work = mkdtempSync(join(tmpdir(), 'kroma-serve-'));
packLibrary(join(work, 'demo'), MANIFEST, join(work, 'dist', 'modules'));

describe('registryApp', () => {
  const app = registryApp(join(work, 'dist', 'modules'));
  const get = (path: string, origin = 'http://localhost:4173') =>
    app.fetch(new Request(`${origin}${path}`));

  it('serves the descriptor and the index off the bundles on disk', async () => {
    const descriptor = (await (await get('/registry.json')).json()) as { modules: string[] };
    expect(descriptor.modules).toEqual(['com.acme.demo']);
    const index = (await (await get('/index.json')).json()) as { id: string; version: string }[];
    expect(index[0]).toMatchObject({ id: 'com.acme.demo', version: '1.2.0' });
  });

  it('points artifacts at the origin the request arrived at', async () => {
    for (const origin of ['http://localhost:4173', 'http://192.168.1.50:8080']) {
      const index = (await (await get('/index.json', origin)).json()) as {
        artifacts: { url: string }[];
      }[];
      expect(index[0]?.artifacts[0]?.url).toBe(`${origin}/com.acme.demo.kmod`);
    }
  });

  it('serves one module record, and 404s one it does not carry', async () => {
    const record = (await (await get('/m/com.acme.demo.json')).json()) as { latest: string };
    expect(record.latest).toBe('1.2.0');
    expect((await get('/m/com.acme.nope.json')).status).toBe(404);
  });

  it('serves the schemas, versioned and aliased', async () => {
    const pinned = (await (await get('/schemas/2/manifest.json')).json()) as { $id: string };
    expect(pinned.$id).toBe('https://modules.kroma.tv/schemas/2/manifest.json');
    expect((await get('/schemas/manifest.json')).status).toBe(200);
    expect((await get('/schemas/nope.json')).status).toBe(404);
    expect((await get('/schemas/2/nope.json')).status).toBe(404);
  });

  it('serves a bundle it listed, and nothing else', async () => {
    expect((await get('/com.acme.demo.kmod')).status).toBe(200);
    expect((await get('/../etc/passwd.kmod')).status).toBe(404);
    expect((await get('/other.kmod')).status).toBe(404);
  });

  it('hands a bundle over as bytes rather than as a document', async () => {
    const res = await get('/com.acme.demo.kmod');

    expect(res.headers.get('content-type')).toBe('application/octet-stream');
    expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(0);
  });

  it('lets a page on any origin read the JSON documents', async () => {
    const paths = [
      '/registry.json',
      '/index.json',
      '/m/com.acme.demo.json',
      '/schemas/2/manifest.json',
    ];

    const allowed = await Promise.all(
      paths.map(async (path) => (await get(path)).headers.get('access-control-allow-origin')),
    );

    expect(allowed).toEqual(['*', '*', '*', '*']);
  });
});

describe('serveCommand', () => {
  it('serves the bundles packed here until it is stopped, and says where', () => {
    const serve = vi.fn();
    vi.stubGlobal('Bun', { serve });
    vi.spyOn(console, 'log').mockImplementation(() => undefined);

    void serveCommand({ cwd: work });
    void serveCommand({ cwd: work, port: 8080 });

    const said = vi.mocked(console.log).mock.calls.flat().join('\n');
    expect(serve.mock.calls.map(([options]) => options.port)).toEqual([4173, 8080]);
    expect(said).toContain('  com.acme.demo  v1.2.0');
    expect(said).toContain('http://localhost:8080/registry.json');
  });
});
