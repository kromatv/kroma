// The beacon a television raises when it has no DNS-SD API of its own.
//
// Apple TV and Android TV publish `_kroma-tv._tcp` through the platform
// (@kromatv/lan-beacon). A webOS or Tizen set runs its UI in a browser, which has
// no such API at all - but both platforms let an app ship a service beside that
// browser, and a service has a UDP socket. That is all multicast DNS is, so the
// beacon is the same on every television and only the thing that HOSTS it
// differs (see docs/tv-pairing.md).
//
// Node's `dgram` and nothing else: a service bundle that has to carry a
// dependency tree is one more thing to package, sign and keep current on a
// platform where updating is slow.

import { createSocket, type RemoteInfo, type Socket } from 'node:dgram';
import { networkInterfaces } from 'node:os';
import {
  answerPacket,
  asksAbout,
  MDNS_ADDRESS,
  MDNS_PORT,
  readQuestions,
  type ServiceRecord,
} from './wire';

/** How long a resolver may cache the records, in seconds. */
const TTL = 120;
// Re-announced well inside the TTL, so a set that was asleep during a browse is
// still found without anyone asking again.
const REANNOUNCE_MS = 45_000;
// The first announcement is sent three times: multicast is lossy, and the whole
// point is to be heard the moment the television appears.
const ANNOUNCE_BURST = [0, 250, 1000];

export interface BeaconOptions {
  /** What a phone shows: the name the owner gave this television. */
  instance: string;
  /** The service being advertised. Defaults to the one a phone browses for. */
  type?: string;
  /** The port the television answers on; the record needs one even when the
   *  proof in the TXT is what the phone is really after. */
  port?: number;
  /** The text record - `proof` is what makes a beacon worth hearing. */
  txt?: Readonly<Record<string, string>>;
  /** Overrides the host name the records point at. */
  host?: string;
}

export interface Beacon {
  /** Withdraws the service: a goodbye with TTL 0, then the socket closes. */
  stop(): void;
}

/** Every IPv4 address of this machine that is worth publishing. */
export function localAddresses(): string[] {
  const out: string[] = [];
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) {
        out.push(entry.address);
      }
    }
  }
  return out;
}

function hostLabel(instance: string): string {
  const slug =
    instance
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .split('-')
      .filter(Boolean)
      .join('-') || 'kroma-tv';
  return `${slug}.local`;
}

function serviceOf(options: Readonly<BeaconOptions>): ServiceRecord {
  return {
    instance: options.instance,
    type: options.type ?? '_kroma-tv._tcp.local',
    host: options.host ?? hostLabel(options.instance),
    port: options.port ?? 8080,
    txt: options.txt ?? {},
    addresses: localAddresses(),
    ttl: TTL,
  };
}

type Address = Pick<RemoteInfo, 'address' | 'port'>;

const GROUP: Address = { address: MDNS_ADDRESS, port: MDNS_PORT };

function joinGroup(socket: Socket): void {
  try {
    socket.setMulticastTTL(255);
    socket.setMulticastLoopback(true);
    socket.addMembership(MDNS_ADDRESS);
  } catch {
    // Some interfaces refuse the group; the others still carry it.
  }
}

/**
 * Raise the beacon. Returns as soon as the socket is bound; the announcements
 * carry on until `stop()`.
 */
export function publish(options: Readonly<BeaconOptions>): Beacon {
  const service = serviceOf(options);
  const socket = createSocket({ type: 'udp4', reuseAddr: true });
  const timers: ReturnType<typeof setTimeout>[] = [];
  let stopped = false;

  const send = (record: ServiceRecord, to: Address) => {
    if (!stopped) {
      socket.send(answerPacket(record), to.port, to.address, () => undefined);
    }
  };
  const announce = () => send(service, GROUP);

  socket.on('message', (message, asker) => {
    if (!readQuestions(message).some((question) => asksAbout(question, service))) {
      return;
    }
    // Answered to the group rather than to the asker: every other phone in the
    // room is looking for the same thing, and one packet serves them all.
    announce();
    if (asker.port !== MDNS_PORT) {
      send(service, asker);
    }
  });

  // A socket that cannot bind must not take the app down with it: a television
  // whose beacon fails is one a phone finds through the server instead.
  socket.on('error', () => undefined);

  socket.bind(MDNS_PORT, () => {
    joinGroup(socket);
    timers.push(
      ...ANNOUNCE_BURST.map((delay) => setTimeout(announce, delay)),
      setInterval(announce, REANNOUNCE_MS),
    );
  });

  return {
    stop() {
      if (stopped) {
        return;
      }
      // The goodbye goes out BEFORE the flag: a phone that keeps a departed
      // television on screen is worse than one that finds it a moment late.
      send({ ...service, ttl: 0 }, GROUP);
      stopped = true;
      timers.forEach(clearTimeout);
      setTimeout(() => socket.close(), 50);
    },
  };
}

export type { ServiceRecord } from './wire';
export { MDNS_ADDRESS, MDNS_PORT } from './wire';
