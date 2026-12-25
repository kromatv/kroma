// The owner's name lives in webOS's preferences service. It is asked over `PalmServiceBridge`:
// `webOS.service.request` comes from webOSTV.js, which this build does not load.

import { type DeviceNameSource, lateDeviceName } from '@kromatv/tv';
import { z } from 'zod';

const SERVICE = 'luna://com.webos.service.preferences/systemProperties';
const DEVICE_NAME_KEY = 'com.webos.service.properties.deviceName';

interface Bridge {
  onservicecallback: ((message: string) => void) | null;
  call(uri: string, payload: string): void;
}

interface WebOsGlobals {
  PalmServiceBridge?: new () => Bridge;
  // There only when a shell loaded webOSTV.js.
  webOS?: { deviceInfo?: (callback: (info: unknown) => void) => void };
}

// The bus has answered in both shapes across versions.
const NameRow = z.object({ [DEVICE_NAME_KEY]: z.string() });
const Reply = z.object({ values: z.array(z.unknown()) });
const DeviceInfo = z.object({ modelName: z.string() });

const MAX_REPLY = 8192;

function readDeviceName(message: string): string | null {
  if (message.length > MAX_REPLY) {
    return null;
  }
  const body: unknown = JSON.parse(message);
  const reply = Reply.safeParse(body);
  for (const row of reply.success ? reply.data.values : [body]) {
    const named = NameRow.safeParse(row);
    if (named.success) {
      return named.data[DEVICE_NAME_KEY];
    }
  }
  return null;
}

// The bus holds no reference to a bridge, so one in a local is collected before its reply lands.
const pending = new Set<Bridge>();

function askPreferences(globals: WebOsGlobals, found: (name: string) => void): boolean {
  const Bridge = globals.PalmServiceBridge;
  if (!Bridge) {
    return false;
  }
  const bridge = new Bridge();
  pending.add(bridge);
  bridge.onservicecallback = (message) => {
    pending.delete(bridge);
    try {
      const name = readDeviceName(message);
      if (name) {
        found(name);
      }
    } catch {
      /* a bus that answered with something else is a bus with nothing to say */
    }
  };
  // The payload is an array of key objects, not an object.
  bridge.call(`${SERVICE}/getSomeSysPropertiesObj`, JSON.stringify([{ key: DEVICE_NAME_KEY }]));
  return true;
}

function askDeviceInfo(globals: WebOsGlobals, found: (name: string) => void): void {
  globals.webOS?.deviceInfo?.((info) => {
    const parsed = DeviceInfo.safeParse(info);
    if (parsed.success) {
      found(parsed.data.modelName);
    }
  });
}

/** Ask the platform what it is called. Safe in a browser, where neither the
 * bridge nor `webOS` exists and the source answers null for the session. */
export function resolveWebOsDeviceName(): DeviceNameSource {
  const name = lateDeviceName();
  const globals = globalThis as unknown as WebOsGlobals;
  try {
    if (!askPreferences(globals, (value) => name.found(value))) {
      askDeviceInfo(globals, (value) => name.found(value));
    }
  } catch {
    /* absent on this firmware */
  }
  return name;
}
