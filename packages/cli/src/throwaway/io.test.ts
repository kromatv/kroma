import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { listening, onPath } from './io';

const work = mkdtempSync(join(tmpdir(), 'kroma-io-'));
const servers: Server[] = [];
afterAll(() => {
  servers.forEach((server) => server.close());
});

function bound(): Promise<{ server: Server; port: number }> {
  const server = createServer();
  servers.push(server);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({ server, port: typeof address === 'object' && address ? address.port : 0 });
    });
  });
}

describe('listening', () => {
  it('hears a server on the port', async () => {
    const { port } = await bound();

    expect(await listening('127.0.0.1', port)).toBe(true);
  });

  it('hears nothing on a port no one holds', async () => {
    const { server, port } = await bound();
    await new Promise((resolve) => server.close(resolve));

    expect(await listening('127.0.0.1', port)).toBe(false);
  });
});

describe('onPath', () => {
  it('finds a program on the PATH and not one that is absent', () => {
    writeFileSync(join(work, 'docker'), '#!/bin/sh\n');
    chmodSync(join(work, 'docker'), 0o755);
    vi.stubEnv('PATH', work);

    expect([onPath('docker'), onPath('podman')]).toEqual([true, false]);
  });

  it('finds nothing where there is no PATH', () => {
    vi.stubEnv('PATH', undefined);

    expect(onPath('docker')).toBe(false);
  });
});
