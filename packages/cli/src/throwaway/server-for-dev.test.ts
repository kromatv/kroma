import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeIo, SERVER_BINARY } from './io.fixture';
import { serverForDev } from './server-for-dev';

const work = mkdtempSync(join(tmpdir(), 'kroma-throwaway-'));

const IMAGE = 'ghcr.io/kromatv/kroma:stable';
const manifest = { id: 'tv.acme.notes', name: 'Notes', version: '0.1.0' };

const outside = { dir: join(work, 'tv.acme.notes'), manifest };
mkdirSync(outside.dir);

function checkout() {
  const repo = mkdtempSync(join(work, 'repo-'));
  mkdirSync(join(repo, 'server'));
  writeFileSync(join(repo, 'package.json'), '{}');
  writeFileSync(join(repo, 'server', 'Cargo.toml'), '[package]\nname = "kroma-server"\n');
  const module = join(repo, 'modules', 'tv.acme.notes');
  mkdirSync(module, { recursive: true });
  return { dir: module, manifest };
}

const page = () => new Response('<html></html>');

beforeEach(() => {
  vi.stubEnv('KROMA_CLI_CONFIG', join(work, 'no-login.json'));
  vi.stubEnv('KROMA_SERVER', undefined);
  vi.stubEnv('KROMA_TOKEN', undefined);
  vi.stubEnv('KROMA_SERVER_BIN', undefined);
  vi.stubEnv('TMPDIR', work);
  vi.stubEnv('XDG_CACHE_HOME', work);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

describe('serverForDev', () => {
  it('keeps the running server and its login when something listens on the port', async () => {
    vi.stubEnv('KROMA_TOKEN', 'login-token');
    const { io, spawned } = fakeIo({ listening: true });

    const server = await serverForDev({}, checkout(), io);

    expect(server).toEqual({
      url: 'http://localhost:4040',
      token: 'login-token',
      throwaway: false,
      web: 'http://localhost:3000',
    });
    expect(spawned).toEqual([]);
  });

  it.each([
    ['another machine', 'http://nas.local:4040'],
    ['a loopback address on https', 'https://localhost:4443'],
    ['an address that is none', 'http://not an address'],
  ])('never starts a server for %s, and asks for its login', async (_, address) => {
    const { io, spawned } = fakeIo({ onPath: ['docker'] });

    const server = serverForDev({ server: address }, checkout(), io);

    await expect(server).rejects.toThrow(`kroma login ${address}`);
    expect(spawned).toEqual([]);
  });

  it('builds the server from the repository the module sits in when nothing listens', async () => {
    const { io, spawned } = fakeIo();

    const server = await serverForDev({}, checkout(), io);

    expect(server).toMatchObject({
      url: 'http://127.0.0.1:4040',
      token: 'owner-token',
      throwaway: true,
    });
    expect(spawned.map((s) => s.command)).toEqual(['cargo', SERVER_BINARY]);
    expect(spawned[1]?.options.env).toMatchObject({
      KROMA_HOST: '127.0.0.1',
      KROMA_PORT: '4040',
      KROMA_WEB_DIR: expect.stringMatching(/clients\/web\/dist\/client$/),
    });
  });

  it.each([
    ['localhost:4141', 'http://127.0.0.1:4141', { KROMA_HOST: '127.0.0.1', KROMA_PORT: '4141' }],
    ['http://localhost', 'http://127.0.0.1:80', { KROMA_HOST: '127.0.0.1', KROMA_PORT: '80' }],
    ['http://[::1]:4141', 'http://[::1]:4141', { KROMA_HOST: '::1', KROMA_PORT: '4141' }],
  ])('runs the binary it is given on the loopback address %s', async (server, url, env) => {
    const { io, spawned } = fakeIo();

    const dev = await serverForDev({ server, serverBin: '/opt/kroma-server' }, outside, io);

    expect(dev.url).toBe(url);
    expect(spawned.map((s) => s.command)).toEqual(['/opt/kroma-server']);
    expect(spawned[0]?.options.env).toMatchObject({ ...env, KROMA_WEB_DIR: '' });
  });

  it('runs the published image, reachable from this machine only, outside the repository', async () => {
    const { io, spawned } = fakeIo({ onPath: ['docker'] });

    await serverForDev({}, outside, io);

    const run = spawned.find((s) => s.args[0] === 'run')?.args;
    expect(spawned[0]?.args).toEqual(['pull', IMAGE]);
    expect(run).toEqual(expect.arrayContaining(['--rm', '127.0.0.1:4040:4040', IMAGE]));
  });

  it('names every way to a server when this machine has none', async () => {
    const { io, spawned } = fakeIo();

    const server = serverForDev({}, outside, io);

    await expect(server).rejects.toThrow(
      /--server-bin.*\n.*repository.*\n.*Docker.*\n.*--server <url>/,
    );
    expect(spawned).toEqual([]);
  });

  it('shows only what the server logs of the module, or all of it when asked', async () => {
    const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    const quiet = fakeIo();
    const loud = fakeIo();
    const serverBin = '/opt/kroma-server';
    await serverForDev({ serverBin }, outside, quiet.io);
    await serverForDev({ serverBin, serverLogs: true }, outside, loud.io);

    quiet.spawned[0]?.child.stdout.write('[tv.acme.notes] INFO ready\n INFO scan: done\n');
    loud.spawned[0]?.child.stdout.write(' INFO scan: done\n');
    await new Promise(setImmediate);

    expect(write.mock.calls.map(([line]) => line)).toEqual([
      '[tv.acme.notes] INFO ready\n',
      ' INFO scan: done\n',
    ]);
  });

  it('points at the web client the server serves, and names the owner to sign in as', async () => {
    const { io } = fakeIo({ routes: { 'GET /': page } });

    await serverForDev({ serverBin: '/opt/kroma-server' }, outside, io);

    const said = vi.mocked(console.log).mock.calls.join('\n');
    expect(said).toContain('open http://127.0.0.1:4040');
    expect(said).toMatch(/sign in as dev, password \S{16}/);
  });

  it('points at the Vite web client inside the repository when the server serves none', async () => {
    const { io } = fakeIo();

    await serverForDev({ server: 'http://localhost:4141' }, checkout(), io);

    const said = vi.mocked(console.log).mock.calls.join('\n');
    expect(said).toContain('KROMA_SERVER_URL=http://127.0.0.1:4141 bun run dev:web');
  });
});
