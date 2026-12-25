/** A browser has no DNS-SD, and a webOS JS Service is Node, with a UDP socket: it publishes the
 * `_kroma-tv._tcp` record of docs/tv-pairing.md for the app. The television provides
 * `webos-service`, which is not on npm. */

import { type Beacon, publish } from '@kromatv/mdns-beacon';

import Service from 'webos-service';
import { z } from 'zod';
import { registerNetworkService } from './network-service';

const SERVICE_ID = 'tv.kroma.webos.service';
const txtSchema = z
  .record(z.string().nonempty().max(63), z.unknown())
  .refine((value) => Object.keys(value).length <= 64);
const txtValue = z.string().nonempty().max(255);

function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/** Register handlers whose active beacon belongs to this Luna service. */
export function registerBeaconService(service: Service): () => void {
  let beacon: Beacon | null = null;
  function stop(): void {
    beacon?.stop();
    beacon = null;
  }

  service.register('publish', (message) => {
    const name = text(message.payload.name);
    if (!name) {
      message.respond({ returnValue: false, errorText: 'name required' });
      return;
    }
    const txt: Record<string, string> = {};
    const given = txtSchema.safeParse(message.payload.txt);
    if (given.success) {
      for (const [key, value] of Object.entries(given.data)) {
        const line = txtValue.safeParse(value);
        if (line.success && new TextEncoder().encode(`${key}=${line.data}`).length <= 255) {
          txt[key] = line.data;
        }
      }
    }
    stop();
    beacon = publish({ instance: name, txt });
    message.respond({ returnValue: true });
  });

  service.register('unpublish', (message) => {
    stop();
    message.respond({ returnValue: true });
  });
  return stop;
}

const service = new Service(SERVICE_ID);
registerBeaconService(service);
registerNetworkService(service);
