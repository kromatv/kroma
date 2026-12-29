import { createServer, type Server } from 'node:net';
import type { AddressInfo } from 'node:net';
import { type KexAlgorithm, utils } from 'ssh2';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  devModeKeys,
  type FakeTv,
  type FakeTvOptions,
  PASSPHRASE,
  startFakeTv,
} from './fake-tv.fixture';
import { openSession } from './session';

let privateKey: string;
let tv: FakeTv | null = null;
let other: Server | null = null;

const listening = (server: Server) =>
  new Promise<number>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port));
  });

beforeAll(() => {
  const parsed = utils.parseKey(devModeKeys().encrypted, PASSPHRASE);
  if (parsed instanceof Error) {
    throw parsed;
  }
  privateKey = parsed.getPrivatePEM();
});

afterEach(async () => {
  await tv?.close();
  tv = null;
  other?.close();
  other = null;
});

async function opened(options?: FakeTvOptions) {
  tv = await startFakeTv(options);
  return openSession({ host: tv.host, port: tv.sshPort, privateKey });
}

describe('openSession', () => {
  it.each([
    ['whoami', { code: 127, stdout: '', stderr: 'sh: whoami: not found\n' }],
    ['sleep 60', { code: 1, stdout: '', stderr: '' }],
  ])('runs %s and answers what it printed and how it ended', async (command, answer) => {
    const session = await opened();

    const ran = await session.exec(command);
    session.end();

    expect(ran).toEqual(answer);
  });

  it('keeps the first megabyte of a command that prints without end', async () => {
    const session = await opened();

    const { stdout } = await session.exec('yes');
    session.end();

    expect(stdout.length).toBeGreaterThan(1_000_000);
    expect(stdout.length).toBeLessThanOrEqual(1024 * 1024);
  });

  it('fails a command the set would not start', async () => {
    const session = await opened();

    await expect(session.exec('reboot')).rejects.toThrow('Unable to exec');
    session.end();
  });

  it('refuses a command that exited with anything but 0, quoting what it said', async () => {
    const session = await opened();

    await expect(session.run('whoami')).rejects.toThrow(
      "'whoami' exited with 127: sh: whoami: not found",
    );
    session.end();
  });

  it.each<{ offered: KexAlgorithm[]; agreed: KexAlgorithm }>([
    { offered: ['diffie-hellman-group1-sha1'], agreed: 'diffie-hellman-group1-sha1' },
    {
      offered: ['diffie-hellman-group1-sha1', 'diffie-hellman-group14-sha1'],
      agreed: 'diffie-hellman-group14-sha1',
    },
  ])('agrees on $agreed with a set that offers $offered', async ({ offered, agreed }) => {
    const session = await opened({ keyExchanges: offered });

    session.end();

    expect(tv?.agreedExchanges).toEqual([agreed]);
  });

  it('tells the user to turn Dev Mode on when nothing listens on its port', async () => {
    other = createServer();
    const port = await listening(other);
    other.close();

    await expect(openSession({ host: '127.0.0.1', port, privateKey })).rejects.toThrow(
      `nothing answered SSH on 127.0.0.1:${port}: open the Dev Mode app and turn Dev Mode on`,
    );
  });

  it('says what went wrong with a port that does not speak SSH', async () => {
    other = createServer((socket) => socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'));
    const port = await listening(other);

    await expect(openSession({ host: '127.0.0.1', port, privateKey })).rejects.toThrow(
      'the SSH session with 127.0.0.1 failed',
    );
  });
});
