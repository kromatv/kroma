import { createSocket, type Socket } from 'node:dgram';
import { type DnsQuestion, encodeQuery } from './dns';
import { prefixOf, type Subnet } from './lan';

export interface MulticastGroup {
  address: string;
  port: number;
}

type Heard = (message: Buffer, from: { address: string }) => void;

interface Asker {
  socket: Socket;
  reaches: (host: string) => boolean;
}

/**
 * The sockets that speak mDNS on every subnet given, or on the default route
 * when there is none: one per subnet to ask from, and the port every responder
 * shares, to hear what is answered to the whole network. A subnet or a port
 * that cannot be had is done without.
 */
export class MdnsSockets {
  private constructor(
    private readonly group: MulticastGroup,
    private readonly askers: readonly Asker[],
    private readonly shared: Socket | null,
  ) {}

  static async open(group: MulticastGroup, subnets: readonly Subnet[]): Promise<MdnsSockets> {
    const known = new Set(subnets.map((subnet) => subnet.prefix));
    const opened =
      subnets.length > 0
        ? await Promise.all(subnets.map((subnet) => askerOn(subnet, known)))
        : [await defaultAsker()];
    const askers = opened.filter((asker) => asker !== null);
    const shared = await listener(
      group,
      subnets.map((subnet) => subnet.address),
    );
    return new MdnsSockets(group, askers, shared);
  }

  /** Asks the whole network, and each host in `direct` from the subnets that reach it. */
  ask(questions: readonly DnsQuestion[], direct: readonly string[] = []): void {
    const { address, port } = this.group;
    for (const { socket, reaches } of this.askers) {
      const targets = [address, ...direct.filter(reaches)];
      for (const question of questions) {
        const query = encodeQuery([question], true);
        for (const target of targets) {
          socket.send(query, port, target, () => undefined);
        }
      }
    }
  }

  onMessage(heard: Heard): void {
    for (const socket of this.all()) {
      socket.on('message', heard);
    }
  }

  close(): void {
    for (const socket of this.all()) {
      socket.close();
    }
  }

  private all(): Socket[] {
    const asking = this.askers.map((asker) => asker.socket);
    return this.shared ? [...asking, this.shared] : asking;
  }
}

function bound(port: number, address?: string): Promise<Socket | null> {
  const socket = createSocket({ type: 'udp4', reuseAddr: true });
  return new Promise((resolve) => {
    socket.once('error', () => {
      socket.close();
      resolve(null);
    });
    socket.bind(port, address, () => {
      socket.removeAllListeners('error');
      socket.on('error', () => undefined);
      resolve(socket);
    });
  });
}

async function defaultAsker(): Promise<Asker | null> {
  const socket = await bound(0);
  return socket && { socket, reaches: () => true };
}

async function askerOn(subnet: Subnet, known: ReadonlySet<string>): Promise<Asker | null> {
  const socket = await bound(0, subnet.address);
  if (!socket) {
    return null;
  }
  try {
    socket.setMulticastInterface(subnet.address);
  } catch {
    socket.close();
    return null;
  }
  const reaches = (host: string) => {
    const prefix = prefixOf(host) ?? '';
    return prefix === subnet.prefix || !known.has(prefix);
  };
  return { socket, reaches };
}

async function listener(
  group: MulticastGroup,
  addresses: readonly string[],
): Promise<Socket | null> {
  const socket = await bound(group.port);
  if (!socket) {
    return null;
  }
  let joined = 0;
  for (const address of addresses) {
    try {
      socket.addMembership(group.address, address);
      joined += 1;
    } catch {
      continue;
    }
  }
  if (joined > 0) {
    return socket;
  }
  socket.close();
  return null;
}
