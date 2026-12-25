// `webapis.network.getTVName()` is the name in the television's Settings. Each source is optional:
// they differ by firmware, and a browser has none.

import { type DeviceNameSource, lateDeviceName } from '@kromatv/tv';
import { z } from 'zod';

interface TizenGlobals {
  webapis?: {
    network?: {
      getTVName?: () => string;
    };
    productinfo?: {
      getRealModel?: () => string;
      getModelCode?: () => string;
    };
  };
  tizen?: {
    systeminfo?: {
      getCapability?: (key: string) => unknown;
      getPropertyValue?: (
        property: string,
        onSuccess: (value: unknown) => void,
        onError?: (error: unknown) => void,
      ) => void;
    };
  };
}

const Name = z.string().trim().nonempty();
const Build = z.object({ model: Name });

function view(): TizenGlobals {
  return globalThis as unknown as TizenGlobals;
}

function firstName(...candidates: Array<() => unknown>): string | null {
  for (const read of candidates) {
    try {
      const parsed = Name.safeParse(read());
      if (parsed.success) {
        return parsed.data;
      }
    } catch {
      /* absent on this firmware */
    }
  }
  return null;
}

function readSync(): string | null {
  const { webapis, tizen } = view();
  return firstName(
    () => webapis?.network?.getTVName?.(),
    () => webapis?.productinfo?.getRealModel?.(),
    () => tizen?.systeminfo?.getCapability?.('http://tizen.org/system/model_name'),
  );
}

// `BUILD` has the friendliest model name, and is the only one that answers later.
function readBuild(found: (name: string) => void): void {
  const { tizen } = view();
  try {
    tizen?.systeminfo?.getPropertyValue?.(
      'BUILD',
      (value) => {
        const build = Build.safeParse(value);
        if (build.success) {
          found(build.data.model);
        }
      },
      () => undefined,
    );
  } catch {
    /* absent on this firmware */
  }
}

/** Ask the platform what it is called. Safe to call in a browser, where every
 * source is missing and the source answers null for the session. */
export function resolveTizenDeviceName(): DeviceNameSource {
  const name = lateDeviceName();
  const sync = readSync();
  if (sync) {
    name.found(sync);
  } else {
    readBuild((value) => name.found(value));
  }
  return name;
}
