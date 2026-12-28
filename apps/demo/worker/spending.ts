/** What one copy of the server is given. */
export const SIZE = { vcpu: 0.5, memoryMib: 512, diskMb: 4000 };

// Cloudflare's prices for containers, in millionths of a dollar. What the plan includes is
// not deducted, so the real bill is always the smaller one.
const MEMORY_GIB_SECOND = 2.5;
const DISK_GB_SECOND = 0.07;
const CPU_SECOND = 20;
const SENT_GB = 50_000;

/** What a copy used since the last time it was asked. */
export interface Usage {
  seconds: number;
  cpuSeconds: number;
  sentBytes: number;
}

/** What that costs, in millionths of a dollar. */
export function costOf({ seconds, cpuSeconds, sentBytes }: Usage): number {
  const held = (SIZE.memoryMib / 1024) * MEMORY_GIB_SECOND + (SIZE.diskMb / 1000) * DISK_GB_SECOND;
  return Math.ceil(seconds * held + cpuSeconds * CPU_SECOND + (sentBytes / 1e9) * SENT_GB);
}

const TICKS_PER_SECOND = 100;

/** What a machine has used since it started. */
export interface Counters {
  cpuSeconds: number;
  sentBytes: number;
}

/** Reads Linux's `/proc/stat` followed by `/proc/net/dev`. */
export function readCounters(text: string): Counters {
  const lines = text.split('\n').map((line) => line.trim());
  const total = lines.find((line) => line.startsWith('cpu '));
  const [, user, nice, system, , , irq, softirq] = total?.split(/\s+/).map(Number) ?? [];
  const ticks = [user, nice, system, irq, softirq].reduce<number>((sum, n) => sum + (n ?? 0), 0);
  const sentBytes = lines
    .filter((line) => line.includes(':') && !line.startsWith('lo:'))
    .map((line) =>
      Number(
        line
          .slice(line.indexOf(':') + 1)
          .trim()
          .split(/\s+/)[8] ?? 0,
      ),
    )
    .reduce((sum, sent) => sum + sent, 0);
  return { cpuSeconds: ticks / TICKS_PER_SECOND, sentBytes };
}
