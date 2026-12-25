// A browser reads neither its hardware address nor its network one, so the JS Service answers
// (src/network-service.ts).

import { z } from 'zod';

const SERVICE = 'luna://tv.kroma.webos.service/network';
const MAX_REPLY = 1024;

interface Bridge {
  onservicecallback: ((message: string) => void) | null;
  call(uri: string, payload: string): void;
}

declare const PalmServiceBridge: (new () => Bridge) | undefined;
declare const PalmSystem: { identifier?: string } | undefined;

// Reading a global that was never declared throws.
function platform<T>(read: () => T | undefined): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

const Link = z.object({ address: z.string(), mac: z.string() });

function readLink(message: string): z.infer<typeof Link> | null {
  if (message.length > MAX_REPLY) {
    return null;
  }
  try {
    const link = Link.safeParse(JSON.parse(message));
    return link.success ? link.data : null;
  } catch {
    return null;
  }
}

// The bus holds no reference to a bridge: the answer's continuation names it, and keeps it.
function askLink(): Promise<z.infer<typeof Link> | null> {
  const Bus = platform(() => PalmServiceBridge);
  if (!Bus) {
    return Promise.resolve(null);
  }
  const bridge = new Bus();
  const answer = new Promise<string>((resolve) => {
    bridge.onservicecallback = resolve;
  });
  bridge.call(SERVICE, '{}');
  return answer.then((message) => {
    bridge.onservicecallback = null;
    return readLink(message);
  });
}

// One firmware writes the id alone, another follows it with the process number.
function appId(): string | undefined {
  return platform(() => PalmSystem?.identifier)?.split(' ')[0] || undefined;
}

/** The hardware address and the network address of the interface this set is
 * connected by, and the id this app is installed under. Safe in a browser,
 * where every source is missing. */
export async function webOsWakeHint(): Promise<unknown> {
  const link = await askLink();
  return { mac: link?.mac, address: link?.address, appId: appId() };
}
