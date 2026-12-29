import type { Flow } from '@kromatv/client/network';
import type { Format } from '@kromatv/ui';

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const NOTHING = '-';
const TO_THE_SECOND = { hour: '2-digit', minute: '2-digit', second: '2-digit' } as const;

/** A connection's duration at the scale it was lived: milliseconds under a
 * second, tenths of a second under a minute, then minutes and seconds. */
export function flowDuration(ms: number, fmt: Pick<Format, 'decimal'>): string {
  if (ms < SECOND_MS) {
    return `${Math.round(ms)} ms`;
  }
  if (ms < MINUTE_MS) {
    return `${fmt.decimal(ms / SECOND_MS, 1)} s`;
  }
  const totalSeconds = Math.round(ms / SECOND_MS);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds > 0 ? `${minutes} min ${seconds} s` : `${minutes} min`;
}

/** The time of day a connection was made, to the second. */
export function flowTime({ at }: Pick<Flow, 'at'>, fmt: Pick<Format, 'time'>): string {
  return fmt.time(at, TO_THE_SECOND) ?? NOTHING;
}

/** Received then sent, or a dash when the connection carried nothing. */
export function flowVolume(
  flow: Pick<Flow, 'bytesIn' | 'bytesOut'>,
  fmt: Pick<Format, 'bytes'>,
): string {
  if (flow.bytesIn === 0 && flow.bytesOut === 0) {
    return NOTHING;
  }
  return `${fmt.bytes(flow.bytesIn)} / ${fmt.bytes(flow.bytesOut)}`;
}

/** `host:port`, with an IPv6 address bracketed as in a URL. */
export function destination(host: string, port: number): string {
  return host.includes(':') ? `[${host}]:${port}` : `${host}:${port}`;
}

/** What a connection did, on one line: its method, its status where it got
 * one, what it carried where it carried anything, and how long it took. */
export function flowFacts(
  flow: Pick<Flow, 'method' | 'status' | 'bytesIn' | 'bytesOut' | 'durationMs'>,
  fmt: Pick<Format, 'bytes' | 'decimal'>,
): string {
  const facts = [
    flow.method,
    flow.status?.toString(),
    flowVolume(flow, fmt),
    flowDuration(flow.durationMs, fmt),
  ];
  return facts.filter((fact) => fact !== undefined && fact !== NOTHING).join(' · ');
}
