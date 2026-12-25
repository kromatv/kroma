// A browser has no DNS-SD, so the JS Service packaged beside the app publishes the record
// (src/beacon-service.ts).

import type { LanDiscoveryBridge, LanService } from '@kromatv/core';

const SERVICE = 'luna://tv.kroma.webos.service';

interface Bridge {
  onservicecallback: ((message: string) => void) | null;
  call(uri: string, payload: string): void;
}

interface WebOsGlobals {
  PalmServiceBridge?: new () => Bridge;
}

// The bus holds no reference to a bridge, so one in a local is collected before its reply lands.
const pending = new Set<Bridge>();

function call(uri: string, payload: Record<string, unknown>): boolean {
  const { PalmServiceBridge } = globalThis as unknown as WebOsGlobals;
  if (!PalmServiceBridge) {
    return false;
  }
  const bridge = new PalmServiceBridge();
  pending.add(bridge);
  bridge.onservicecallback = () => {
    pending.delete(bridge);
  };
  bridge.call(uri, JSON.stringify(payload));
  return true;
}

/**
 * This television's DNS-SD stack, or undefined on a build with no bus to reach
 * (the browser preview, a desktop run). Undefined IS the capability check: the
 * handoff loop then falls back to the server, exactly as it does on Tizen.
 */
export function webOsLan(): LanDiscoveryBridge | undefined {
  if (!(globalThis as unknown as WebOsGlobals).PalmServiceBridge) {
    return undefined;
  }
  return {
    publish(service: LanService) {
      call(`${SERVICE}/publish`, { name: service.name, txt: service.txt });
      return () => {
        call(`${SERVICE}/unpublish`, {});
      };
    },
  };
}
