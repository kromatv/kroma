import { createServer, type Server, type Socket } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { askRelay, clientHello } from './ask-relay';

const ALERT = [21, 3, 3, 0, 2, 2, 112];
const LOCAL = '127.0.0.1';

const open: Server[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  for (const server of open.splice(0)) {
    server.close();
  }
});

async function relay(answer: (socket: Socket, hello: Buffer) => void): Promise<number> {
  const server = createServer((socket) => {
    socket.on('error', () => undefined);
    socket.once('data', (hello) => answer(socket, Buffer.from(hello)));
  });
  open.push(server);
  await new Promise<void>((resolve) => server.listen(0, LOCAL, resolve));
  const address = server.address();
  return address !== null && typeof address === 'object' ? address.port : 0;
}

const ask = (port: number, patience = 2000) =>
  askRelay(LOCAL, { port, signal: AbortSignal.timeout(patience) });

describe('asking a relay', () => {
  it('is content with the refusal of a name nobody holds', async () => {
    const port = await relay((socket) => socket.end(Uint8Array.from(ALERT)));

    expect(await ask(port)).toBeNull();
  });

  it('asks for a name under the address of the relay', async () => {
    const heard: string[] = [];
    const port = await relay((socket, hello) => {
      heard.push(hello.toString('latin1'));
      socket.end(Uint8Array.from(ALERT));
    });

    await ask(port);

    expect(heard).toEqual([expect.stringContaining('nobody.127.0.0.1')]);
  });

  it('says that another answer is the wrong one', async () => {
    const port = await relay((socket) => socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'));

    expect(await ask(port)).toBe('wrong');
  });

  it('says that a relay which hangs up is silent', async () => {
    const port = await relay((socket) => socket.end());

    expect(await ask(port)).toBe('silent');
  });

  it('says that a relay which never answers is silent', async () => {
    const port = await relay(() => undefined);

    expect(await ask(port, 50)).toBe('silent');
  });

  it('says that a machine with no relay on it cannot be reached', async () => {
    const port = await relay(() => undefined);
    await new Promise((resolve) => open.pop()?.close(resolve));

    expect(await ask(port)).toBe('unreached');
  });
});

describe('the first message of a visit', () => {
  it('states the length of each of its parts', () => {
    const hello = clientHello('nobody.relay.kroma.direct');

    const view = new DataView(hello.buffer);
    expect(view.getUint8(0)).toBe(22);
    expect(view.getUint16(3)).toBe(hello.length - 5);
    expect(view.getUint8(5)).toBe(1);
    expect(view.getUint16(7)).toBe(hello.length - 9);
  });

  it('offers TLS 1.3 alone, to the name it is for', () => {
    vi.spyOn(crypto, 'getRandomValues').mockImplementation((bytes) => bytes);

    const hello = Buffer.from(clientHello('kroma.tv')).toString('hex');

    expect(hello).toBe(
      [
        '16030100830100007f0303',
        '00'.repeat(32),
        '00',
        '00021301',
        '0100',
        '0054',
        '0000000d000b0000086b726f6d612e7476',
        '000a00040002001d',
        '000d0006000404030804',
        '002b0003020304',
        '003300260024001d0020',
        '00'.repeat(32),
      ].join(''),
    );
  });

  it('is never the same twice', () => {
    expect(clientHello('kroma.tv')).not.toEqual(clientHello('kroma.tv'));
  });
});
