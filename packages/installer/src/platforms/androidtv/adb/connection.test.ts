import { generateKeyPairSync } from 'node:crypto';
import { connect, createServer, Socket } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdbConnection, AdbUnpaired, parseBanner } from './connection';
import { answers, type FakeAdbd, fakeAdbd } from './fake-adbd.fixture';
import { listenOnLoopback } from './fake-listener.fixture';
import { type AdbKey, androidPublicKey } from './key';
import { A_AUTH, A_CLSE, A_CNXN, A_OKAY, A_STLS, A_WRTE, encodePacket } from './packet';
import { AdbUnauthorized } from './token-answers';

vi.mock('node:net', async (original) => {
  const net = await original<typeof import('node:net')>();
  return { ...net, connect: vi.fn(net.connect) };
});

const makeKey = (): AdbKey => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicExponent: 65537 });
  return { privateKey, publicKey: androidPublicKey(privateKey, 'kroma@test') };
};
const trustedKey = makeKey();
const strangerKey = makeKey();

let fake: FakeAdbd | null = null;
let connection: AdbConnection | null = null;

async function connectTo(
  options: Parameters<typeof fakeAdbd>[0],
  handshake: Partial<Parameters<typeof AdbConnection.open>[2]> = {},
): Promise<AdbConnection> {
  fake = await fakeAdbd(options);
  connection = await AdbConnection.open('127.0.0.1', fake.port, {
    keys: [trustedKey],
    timeoutMs: 2000,
    ...handshake,
  });
  return connection;
}

const NOTHING = Buffer.alloc(0);
const HANDSHAKE = { keys: [trustedKey], timeoutMs: 1000 };
const WELCOME = encodePacket({
  command: A_CNXN,
  arg0: 0x01000001,
  arg1: 4096,
  payload: Buffer.from('device::ro.product.model=Living room;features=cmd\0'),
});

const said = (command: number, arg1: number, text = '') =>
  encodePacket({ command, arg0: 7, arg1, payload: Buffer.from(text) });

async function saying(
  messages: readonly Buffer[],
  check: (port: number) => Promise<void>,
): Promise<void> {
  const sockets = new Set<Socket>();
  const tv = createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => undefined);
    const [first, ...later] = messages;
    socket.write(first ?? NOTHING);
    socket.on('data', () => socket.write(later.shift() ?? NOTHING));
  });
  const listening = await listenOnLoopback(tv, sockets);
  await check(listening.port);
  await listening.close();
}

afterEach(async () => {
  connection?.close();
  connection = null;
  await fake?.close();
  fake = null;
});

describe('parseBanner', () => {
  it('reads the properties and features a TV announces', () => {
    const banner = parseBanner(
      Buffer.from('device::ro.product.model=SHIELD;ro.product.name=foster;features=cmd,shell_v2\0'),
    );

    expect(banner.props['ro.product.model']).toBe('SHIELD');
    expect(banner.features).toEqual(['cmd', 'shell_v2']);
  });

  it('answers no feature for a TV that announces none', () => {
    expect(parseBanner(Buffer.from('device::')).features).toEqual([]);
  });
});

describe('AdbConnection.open', () => {
  it('lets in a computer whose key the TV trusts, and reads what the TV says', async () => {
    const opened = await connectTo({ trusted: [trustedKey.privateKey], maxData: 8192 });

    expect(opened.banner.props['ro.product.model']).toBe('Fake TV');
    expect(opened.maxPayload).toBe(8192);
    expect(fake?.prompts).toEqual([]);
  });

  it('tries the next key when the TV does not trust the first', async () => {
    const opened = await connectTo(
      { trusted: [trustedKey.privateKey] },
      { keys: [strangerKey, trustedKey] },
    );

    expect(opened.banner.features).toEqual(['cmd']);
  });

  it('connects to a TV that asks for no key at all', async () => {
    expect((await connectTo({})).banner.props['ro.product.model']).toBe('Fake TV');
  });

  it('refuses without asking when the TV trusts no key and asking is not allowed', async () => {
    await expect(
      connectTo({ trusted: [trustedKey.privateKey] }, { keys: [strangerKey] }),
    ).rejects.toBeInstanceOf(AdbUnauthorized);
    expect(fake?.prompts).toEqual([]);
  });

  it('sends its public key and waits for the owner to accept it on the TV', async () => {
    let asked = 0;

    await connectTo(
      { trusted: [trustedKey.privateKey], acceptPrompt: true },
      { keys: [strangerKey], onPrompt: () => (asked += 1) },
    );

    expect(asked).toBe(1);
    expect(fake?.prompts).toEqual([`${strangerKey.publicKey}\0`]);
  });

  it('gives up when nobody accepts the prompt in time', async () => {
    await expect(
      connectTo(
        { trusted: [trustedKey.privateKey] },
        { keys: [strangerKey], onPrompt: () => undefined, promptTimeoutMs: 50 },
      ),
    ).rejects.toThrow('nobody allowed this computer on the TV within two minutes');
  });

  it('speaks TLS to a TV on Wireless debugging that was paired with this computer', async () => {
    const opened = await connectTo({
      tls: true,
      trusted: [trustedKey.privateKey],
      services: { 'shell:getprop': answers('[ro.build.version.release]: [14]\n') },
    });

    const stream = await opened.open('shell:getprop');

    expect(opened.banner.props['ro.product.model']).toBe('Fake TV');
    expect((await stream.readAll(1024)).toString()).toBe('[ro.build.version.release]: [14]\n');
  });

  it('shows a TV on Wireless debugging each key in turn until it knows one', async () => {
    const opened = await connectTo(
      { tls: true, trusted: [trustedKey.privateKey] },
      { keys: [strangerKey, trustedKey] },
    );

    expect(opened.banner.props['ro.product.model']).toBe('Fake TV');
  });

  it('says a TV on Wireless debugging was never paired when it knows none of the keys', async () => {
    const refused = connectTo(
      { tls: true, trusted: [trustedKey.privateKey] },
      { keys: [strangerKey], onPrompt: () => undefined },
    );

    await expect(refused).rejects.toBeInstanceOf(AdbUnpaired);
    expect(fake?.prompts).toEqual([]);
  });

  it('says so when the TV stops answering', async () => {
    await expect(connectTo({ silent: true }, { timeoutMs: 100 })).rejects.toThrow(
      'stopped answering adb',
    );
  });

  it('fails when nothing listens on the port', async () => {
    const { port, close } = await listenOnLoopback(createServer(), new Set());
    await close();

    await expect(AdbConnection.open('127.0.0.1', port, HANDSHAKE)).rejects.toThrow('ECONNREFUSED');
  });

  it('gives up on a TV that does not take the connection in time', async () => {
    vi.mocked(connect).mockReturnValueOnce(new Socket());

    await expect(
      AdbConnection.open('192.168.1.34', 5555, { keys: [], timeoutMs: 20 }),
    ).rejects.toThrow('192.168.1.34:5555 did not answer adb');
  });

  it('says a TV on Wireless debugging was never paired by a computer that has no key', async () => {
    const refused = connectTo({ tls: true, trusted: [trustedKey.privateKey] }, { keys: [] });

    await expect(refused).rejects.toBeInstanceOf(AdbUnpaired);
  });

  it('fails when the TV sends something that is not adb', async () => {
    await saying([Buffer.alloc(24, 1)], async (port) => {
      const opening = AdbConnection.open('127.0.0.1', port, HANDSHAKE);

      await expect(opening).rejects.toThrow('not an adb message');
    });
  });

  it('passes over a message it did not wait for, and reads the welcome that came with it', async () => {
    const early = encodePacket({ command: A_OKAY, arg0: 9, arg1: 9, payload: NOTHING });

    await saying([Buffer.concat([early, WELCOME, early])], async (port) => {
      connection = await AdbConnection.open('127.0.0.1', port, HANDSHAKE);

      expect(connection.banner.props['ro.product.model']).toBe('Living room');
    });
  });

  it('takes a TV that asks for TLS and speaks none for one it was never paired with', async () => {
    const secured = encodePacket({ command: A_STLS, arg0: 1, arg1: 0, payload: NOTHING });

    await saying([secured, Buffer.from('not tls')], async (port) => {
      const opening = AdbConnection.open('127.0.0.1', port, HANDSHAKE);

      await expect(opening).rejects.toBeInstanceOf(AdbUnpaired);
    });
  });
});

describe('AdbConnection.open, a service', () => {
  it('reads what a service answers until it closes', async () => {
    const opened = await connectTo({ services: { 'shell:echo hi': answers('hi\n') } });

    const stream = await opened.open('shell:echo hi');

    expect((await stream.readAll(1024)).toString()).toBe('hi\n');
  });

  it('says so when the TV refuses to open a service', async () => {
    const opened = await connectTo({});

    await expect(opened.open('shell:nothing')).rejects.toThrow(
      'the TV refused to open shell:nothing',
    );
  });

  it('cuts a write larger than the TV accepts into pieces it takes one at a time', async () => {
    const pieces: number[] = [];
    const opened = await connectTo({
      maxData: 1000,
      services: {
        'exec:cat': (side) => {
          side.onData = (data) => {
            pieces.push(data.length);
            if (pieces.reduce((a, b) => a + b) === 2500) {
              side.close();
            }
          };
        },
      },
    });

    const stream = await opened.open('exec:cat');
    await stream.write(Buffer.alloc(2500, 1));

    expect(pieces).toEqual([1000, 1000, 500]);
  });

  it('keeps what it read past the length asked for, for the next read', async () => {
    const opened = await connectTo({ services: { 'shell:abc': answers('abcdef') } });
    const stream = await opened.open('shell:abc');

    expect((await stream.readExactly(2)).toString()).toBe('ab');
    expect((await stream.readExactly(4)).toString()).toBe('cdef');
    await expect(stream.readExactly(1)).rejects.toThrow('closed the stream early');
  });

  it('refuses an answer far longer than expected', async () => {
    const opened = await connectTo({ services: { 'shell:big': answers('x'.repeat(2000)) } });
    const stream = await opened.open('shell:big');

    await expect(stream.readAll(100)).rejects.toThrow('far more than expected');
  });

  it('fails a read when the connection drops under it', async () => {
    const opened = await connectTo({ services: { 'shell:wait': () => undefined } });
    const stream = await opened.open('shell:wait');

    const reading = stream.read();
    await fake?.close();

    await expect(reading).rejects.toThrow('closed the adb connection');
    await expect(stream.write(Buffer.from('late'))).rejects.toThrow('closed the adb connection');
    expect(() => stream.close()).not.toThrow();
  });

  it('passes over what comes for no stream it opened, and what a stream has no use for', async () => {
    const answer = [
      said(A_OKAY, 1),
      said(A_WRTE, 99, 'stray'),
      said(A_AUTH, 1),
      said(A_WRTE, 1, 'hi'),
      said(A_CLSE, 1),
    ];

    await saying([NOTHING, WELCOME, Buffer.concat(answer)], async (port) => {
      connection = await AdbConnection.open('127.0.0.1', port, HANDSHAKE);
      const stream = await connection.open('shell:echo hi');

      expect((await stream.readAll(1024)).toString()).toBe('hi');
    });
  });

  it('fails a write the TV closed the stream on', async () => {
    const opened = await connectTo({ services: { 'shell:gone': (side) => side.close() } });
    const stream = await opened.open('shell:gone');
    await stream.read();

    await expect(stream.write(Buffer.from('late'))).rejects.toThrow('closed the stream');
  });
});
