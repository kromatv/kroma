import type { KromaClient } from '@kromatv/client';
import { CrashReport } from '@kromatv/client/diagnostics';
import type { DeviceStore } from '@kromatv/ui/device-store';
import { z } from 'zod';
import { isTurnedOn } from '../device-switch';
import { isUnreachable } from '../offline/reach';

/** The setting of this phone that sends its server what went wrong in the app. */
export const SENDS_CRASHES = 'kroma.crashReports';

const KEPT = 'kroma.crashes';
const MOST_KEPT = 3;

const Kept = z.array(CrashReport).catch([]);

const listeners = new Set<() => void>();

function kept(store: DeviceStore): CrashReport[] {
  try {
    return Kept.parse(JSON.parse(String(store.getItem(KEPT))));
  } catch {
    return [];
  }
}

function keep(store: DeviceStore, reports: CrashReport[]): void {
  store.setItem(KEPT, JSON.stringify(reports.slice(-MOST_KEPT)));
}

/** Keeps `report` on this phone until its server has it, if the setting is on. */
export function keepCrash(store: DeviceStore, report: CrashReport): void {
  if (isTurnedOn(store, SENDS_CRASHES)) {
    keep(store, [...kept(store), report]);
    listeners.forEach((tell) => tell());
  }
}

/** Calls `listener` each time an error is kept. */
export function onCrash(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Sends the errors kept on this phone, and forgets each one that the server answered for. */
export async function sendCrashes(client: KromaClient, store: DeviceStore): Promise<void> {
  const [report] = kept(store);
  if (!report || !isTurnedOn(store, SENDS_CRASHES)) {
    return;
  }
  const isAnswered = await client.diagnostics.crash(report).then(
    () => true,
    (error: unknown) => !isUnreachable(error),
  );
  if (isAnswered) {
    const others = kept(store).filter(({ capturedAt }) => capturedAt !== report.capturedAt);
    keep(store, others);
    await sendCrashes(client, store);
  }
}
