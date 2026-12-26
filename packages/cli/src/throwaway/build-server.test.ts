import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { buildServer } from './build-server';
import { type FakeChild, fakeIo } from './io.fixture';

const lines = (child: FakeChild, output: unknown[], code: number) => {
  child.stdout.write(output.map((line) => `${JSON.stringify(line)}\n`).join('cargo noise\n'));
  child.end(code);
};

const library = { reason: 'compiler-artifact', target: { name: 'kroma-db' }, executable: null };
const binary = {
  reason: 'compiler-artifact',
  target: { name: 'kroma-server' },
  executable: '/shared/target/debug/kroma-server',
};

const built = (child: FakeChild) =>
  lines(child, [library, binary, { reason: 'build-finished' }], 0);
const broken = (child: FakeChild) => lines(child, [library], 101);

describe('buildServer', () => {
  it('builds the server crate and answers the binary cargo reports', async () => {
    const { io, spawned } = fakeIo({ programs: { cargo: built } });

    const path = await buildServer('/repo', io);

    expect(path).toBe('/shared/target/debug/kroma-server');
    expect(spawned[0]?.options.cwd).toBe('/repo/server');
    expect(spawned[0]?.args).toEqual(expect.arrayContaining(['build', '-p', 'kroma-server']));
  });

  it('fails when cargo does', async () => {
    const { io } = fakeIo({ programs: { cargo: broken } });

    await expect(buildServer('/repo', io)).rejects.toThrow('cargo build -p kroma-server failed');
  });

  it('fails when there is no cargo to start, which leaves no output to read', async () => {
    const missing = Object.assign(new EventEmitter(), {
      stdout: null,
      stderr: null,
      kill: () => false,
    });
    setImmediate(() => missing.emit('error', new Error('spawn cargo ENOENT')));

    const path = buildServer('/repo', { ...fakeIo().io, spawn: () => missing });

    await expect(path).rejects.toThrow('cargo build -p kroma-server failed');
  });
});
