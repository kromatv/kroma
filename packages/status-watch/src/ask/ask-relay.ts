import { connect } from 'node:net';
import type { Why } from '../feed';

const PORT = 443;
const NOBODY_BY_THAT_NAME = [21, 3, 3, 0, 2, 2, 112];

const sized = (bytes: readonly number[]) => [bytes.length >> 8, bytes.length & 255, ...bytes];

/** The first message of a TLS session with `host`, as a visitor's app would send it. */
export function clientHello(host: string): Uint8Array {
  const name = [0, ...sized([...new TextEncoder().encode(host)])];
  const extensions = [
    [0, 0, ...sized(sized(name))],
    [0, 10, ...sized(sized([0, 29]))],
    [0, 13, ...sized(sized([4, 3, 8, 4]))],
    [0, 43, ...sized([2, 3, 4])],
    [0, 51, ...sized(sized([0, 29, ...sized(random(32))]))],
  ].flat();
  const hello = [3, 3, ...random(32), 0, ...sized([19, 1]), 1, 0, ...sized(extensions)];
  return Uint8Array.from([22, 3, 1, ...sized([1, 0, ...sized(hello)])]);
}

const random = (length: number) => [...crypto.getRandomValues(new Uint8Array(length))];

const same = (bytes: Uint8Array) =>
  NOBODY_BY_THAT_NAME.every((byte, index) => bytes[index] === byte);

/**
 * Asks a relay for a name nobody holds, which it answers with one TLS alert. That takes no pass
 * and reaches no server, so it says how the relay is and nothing about who uses it.
 */
export function askRelay(
  host: string,
  { port = PORT, signal }: { port?: number; signal: AbortSignal },
): Promise<Why | null> {
  return new Promise((resolve) => {
    const socket = connect({ host, port });
    let failure: Why = 'unreached';
    const settle = (why: Why | null) => {
      socket.destroy();
      resolve(why);
    };
    signal.addEventListener('abort', () => settle(failure));
    socket.once('error', () => settle(failure));
    socket.once('close', () => settle(failure));
    socket.once('data', (bytes: Uint8Array) => settle(same(bytes) ? null : 'wrong'));
    socket.once('connect', () => {
      failure = 'silent';
      socket.write(clientHello(`nobody.${host}`));
    });
  });
}
