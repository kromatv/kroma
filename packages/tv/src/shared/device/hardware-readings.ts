// A webview may lack these APIs and Hermes has none, so each read answers null and the row hides.

/** Null on any value the running engine will not report. `memoryFreeGb` is the
 * RAM still free right now, and only a native shell can answer it: no Web API
 * reports it, so it stays null on every browser shell. */
export interface ClientHardware {
  cpuCores: number | null;
  memoryGb: number | null;
  memoryFreeGb: number | null;
}

/** A native shell's own way to the numbers no Web API gives it, injected at the
 * app root; when one is set it wins over the browser reads. Memory is bytes.
 * Each answers null when the platform withholds the value. */
export interface HardwareSource {
  cpuCores(): number | null;
  memoryBytes(): number | null;
  freeMemoryBytes(): number | null;
}

export function readClientHardware(source: HardwareSource | null = null): ClientHardware {
  return {
    cpuCores: readCpuCores(source),
    memoryGb: readMemoryGb(source),
    memoryFreeGb: readMemoryFreeGb(source),
  };
}

interface DeviceNavigator {
  hardwareConcurrency?: number;
  deviceMemory?: number;
}

const BYTES_PER_GB = 1024 ** 3;

function readCpuCores(source: HardwareSource | null): number | null {
  const injected = fromSource(source, (s) => s.cpuCores());
  if (injected !== null) {
    return injected;
  }
  const nav = globalThis.navigator as DeviceNavigator | undefined;
  return positive(nav?.hardwareConcurrency);
}

function readMemoryGb(source: HardwareSource | null): number | null {
  const injected = fromSource(source, (s) => s.memoryBytes());
  if (injected !== null) {
    return Math.round(injected / BYTES_PER_GB) || null;
  }
  // No `performance.memory`: that is the heap's cap, not the set's memory.
  const nav = globalThis.navigator as DeviceNavigator | undefined;
  return positive(nav?.deviceMemory);
}

function readMemoryFreeGb(source: HardwareSource | null): number | null {
  const bytes = fromSource(source, (s) => s.freeMemoryBytes());
  return bytes === null ? null : Math.round((bytes / BYTES_PER_GB) * 10) / 10;
}

// A source that throws counts as no answer.
function fromSource(
  source: HardwareSource | null,
  read: (s: HardwareSource) => number | null,
): number | null {
  if (!source) {
    return null;
  }
  try {
    return positive(read(source));
  } catch {
    return null;
  }
}

function positive(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}
