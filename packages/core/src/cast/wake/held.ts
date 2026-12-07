import { type LanSocket, OtherKey, type WakeReach } from './reach';

/** What this device keeps for a television: what it gave when a person
 * accepted this device on its screen, and the key its certificate carried. */
export interface Known {
  given: string | null;
  pin: string | undefined;
}

/** A conversation with a television, and what was known of it when it opened. */
export interface Held {
  socket: LanSocket;
  known: Known;
}

/** What a television gave once it accepted this device, if anything. */
export interface Accepted {
  address: string;
  held: Held;
  given: string | null | undefined;
}

const STRANGER: Known = { given: null, pin: undefined };

/** What this device keeps for the television at `address`. */
export async function knownAt(address: string, reach: WakeReach): Promise<Known> {
  const [given, pin] = await Promise.all([reach.keys?.get(address), reach.pins?.get(address)]);
  return { given: given ?? null, pin: pin ?? undefined };
}

/**
 * Open to a television, held to the key its certificate carried before. One
 * that shows another key is sent nothing it gave: what it gave is forgotten and
 * it is opened again as a stranger, so a person accepts this device on its
 * screen again.
 */
export async function openHeld(
  reach: WakeReach,
  { address, known }: { address: string; known: Known },
  url: (given: string | null) => string,
): Promise<Held> {
  try {
    return { socket: await reach.open(url(known.given), known.pin), known };
  } catch (error) {
    if (!(error instanceof OtherKey)) {
      throw error;
    }
    await reach.keys?.forget(address);
    return { socket: await reach.open(url(null)), known: STRANGER };
  }
}

/** Keep what a television gave, and the key it showed, once it accepted this device. */
export async function remember(
  reach: WakeReach,
  { address, held, given }: Accepted,
): Promise<void> {
  if (given) {
    await reach.keys?.set(address, given);
  }
  const shown = held.socket.key;
  if (shown && shown !== held.known.pin) {
    await reach.pins?.set(address, shown);
  }
}
