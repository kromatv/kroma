import { existsSync, mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type FakeChild, type FakeExits, fakeIo } from './io.fixture';
import { type Address, startThrowaway } from './start';

const work = mkdtempSync(join(tmpdir(), 'kroma-start-'));

const LOCAL: Address = { url: 'http://127.0.0.1:4040', host: '127.0.0.1', port: 4040 };
const BINARY = { kind: 'binary', path: '/opt/kroma-server', repo: null } as const;
const IMAGE = { kind: 'docker', image: 'ghcr.io/kromatv/kroma:stable' } as const;

const crash = (child: FakeChild) => {
  child.stderr.write('error: address already in use\n');
  child.end(1);
};
const refused = () => {
  throw new TypeError('fetch failed');
};
const unavailable = () => new Response('', { status: 503 });
const noImage = (child: FakeChild) => child.end(1);

beforeEach(() => {
  vi.stubEnv('TMPDIR', work);
  vi.stubEnv('XDG_CACHE_HOME', work);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

describe('startThrowaway', () => {
  it('hands the server the demo videos an earlier one wrote', async () => {
    const { io, spawned } = fakeIo();
    await startThrowaway(BINARY, LOCAL, io);
    const data = String(spawned[0]?.options.env?.KROMA_DATA_DIR);

    expect(realpathSync(join(data, 'demo-media'))).toBe(
      realpathSync(join(work, 'kroma', 'demo-media')),
    );
  });

  it('stops the server and removes its data on Ctrl+C', async () => {
    const { io, spawned, exits } = fakeIo();
    await startThrowaway(BINARY, LOCAL, io);
    const data = String(spawned[0]?.options.env?.KROMA_DATA_DIR);

    exits.signals.get('SIGINT')?.();
    await vi.waitFor(() => expect(exits.codes).toEqual([130]));

    expect(spawned[0]?.child.signals).toEqual(['SIGTERM']);
    expect(existsSync(data)).toBe(false);
  });

  it('kills the server and removes its data when the process leaves any other way', async () => {
    const { io, spawned, exits } = fakeIo();
    await startThrowaway(BINARY, LOCAL, io);
    const data = String(spawned[0]?.options.env?.KROMA_DATA_DIR);

    exits.atExit.forEach((leave) => leave());

    expect(spawned[0]?.child.signals).toEqual(['SIGKILL']);
    expect(existsSync(data)).toBe(false);
  });

  it.each([
    ['the process leaves', (exits: FakeExits) => exits.atExit.forEach((leave) => leave())],
    ['Ctrl+C is pressed', (exits: FakeExits) => exits.signals.get('SIGINT')?.()],
  ])('stops the container when %s', async (_, leave) => {
    const { io, spawned, exits } = fakeIo();
    await startThrowaway(IMAGE, LOCAL, io);

    leave(exits);

    const name = spawned.find((s) => s.args[0] === 'run')?.args[3];
    expect(spawned.at(-1)?.args).toEqual(['stop', name]);
  });

  it('mounts the kept demo videos into the container', async () => {
    const { io, spawned } = fakeIo();
    await startThrowaway(IMAGE, LOCAL, io);

    const args = spawned.find((s) => s.args[0] === 'run')?.args;
    expect(args).toContain(`${join(work, 'kroma', 'demo-media')}:/data/demo-media`);
    expect(args?.at(-1)).toBe(IMAGE.image);
  });

  it('publishes the container on the IPv6 loopback when that is the address', async () => {
    const { io, spawned } = fakeIo();

    await startThrowaway(IMAGE, { url: 'http://[::1]:4141', host: '::1', port: 4141 }, io);

    expect(spawned.find((s) => s.args[0] === 'run')?.args).toContain('[::1]:4141:4040');
  });

  it('fails before running anything when the image cannot be pulled', async () => {
    const { io, spawned } = fakeIo({ programs: { docker: noImage } });

    await expect(startThrowaway(IMAGE, LOCAL, io)).rejects.toThrow('docker pull');
    expect(spawned.map((s) => s.args[0])).toEqual(['pull']);
  });

  it('shows the last lines of a server that stops before it answers', async () => {
    const { io } = fakeIo({
      programs: { '/opt/kroma-server': crash },
      routes: { 'GET /api/health': refused },
    });

    const started = startThrowaway(BINARY, LOCAL, io);

    await expect(started).rejects.toThrow(
      /stopped before it answered(.|\n)*address already in use/,
    );
  });

  it('gives up on a server that never answers its health route', async () => {
    const { io, spawned } = fakeIo({ routes: { 'GET /api/health': unavailable } });

    const started = startThrowaway(BINARY, LOCAL, io);

    await expect(started).rejects.toThrow('did not answer within 90s');
    expect(spawned[0]?.child.signals).toEqual(['SIGTERM']);
  });
});
