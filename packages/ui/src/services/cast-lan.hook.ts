import type { DiscoveredTv, LanBeacons, LanDiscoveryBridge } from '@kromatv/core';
import { watchLanBeacons } from '@kromatv/core';
import { useEffect, useEffectEvent, useState } from 'react';
import { useForeground } from '#ui/lib/device/use-foreground.hook';

// Android reports `background` for any activity over the app, the permission
// prompt the browse itself raises included: stopping there would ask again.
const DEPARTURE_GRACE_MS = 15_000;

export interface LanCastOptions {
  /** This device's DNS-SD stack, when it has one. Absent everywhere else, and
   * everything below then reports nothing. */
  lan?: LanDiscoveryBridge;
  /** Gates on being signed in, like the roster it accelerates. */
  enabled: boolean;
  /** Called when a signed-in television is heard that the roster has not
   * listed. The provider answers by refetching. */
  onUnknownReceiver: () => void;
  /** Whether the roster already knows a receiver id. Read at call time, so a
   * roster change does not restart the browse. */
  knowsReceiver: (receiverId: string) => boolean;
}

/** The signed-out televisions in the room, and a nudge to refetch when a
 * signed-in one turns up that the server has not mentioned yet.
 *
 * Listens only while the app is in front, give or take a short grace: the browse
 * is a multicast listener, and on Android a worker thread with it, so a phone in
 * a pocket would otherwise pay for it for the whole signed-in session. */
export function useLanCast(options: LanCastOptions): DiscoveredTv[] {
  const link = useLink(options);
  const [pairable, setPairable] = useState<DiscoveredTv[]>([]);
  const [wasOn, setWasOn] = useState(link);
  if (wasOn !== link) {
    setWasOn(link);
    if (!link) {
      setPairable([]);
    }
  }

  // The same televisions keep the same array: the list is part of the cast
  // context, so a new one would re-render every screen with a cast button.
  const report = useEffectEvent(({ pairable: found, receivers }: LanBeacons) => {
    setPairable((held) => (sameTvs(held, found) ? held : found));
    if (receivers.some((row) => !options.knowsReceiver(row.receiverId))) {
      options.onUnknownReceiver();
    }
  });
  useEffect(() => (link ? watchLanBeacons(link, report) : undefined), [link]);

  return pairable;
}

function useLink({ lan, enabled }: LanCastOptions): LanDiscoveryBridge | null {
  const inFront = useStaysInFront();
  return enabled && inFront && lan?.browse ? lan : null;
}

function useStaysInFront(): boolean {
  const inFront = useForeground();
  const [departed, setDeparted] = useState(!inFront);
  if (inFront && departed) {
    setDeparted(false);
  }

  useEffect(() => {
    if (inFront) {
      return undefined;
    }
    const timer = setTimeout(() => setDeparted(true), DEPARTURE_GRACE_MS);
    return () => clearTimeout(timer);
  }, [inFront]);

  return !departed;
}

const TV_FIELDS = ['handle', 'name', 'platform', 'check', 'proof', 'server'] as const;

function sameTvs(held: readonly DiscoveredTv[], found: readonly DiscoveredTv[]): boolean {
  return (
    held.length === found.length &&
    held.every((row, at) => TV_FIELDS.every((field) => row[field] === found[at]?.[field]))
  );
}
