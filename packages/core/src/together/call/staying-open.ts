const STAYS = 'a=x-kroma-stays-open\r\n';

/** How long a listener keeps a connection to someone who went quiet: turned
 * on again within it, their microphone or camera needs no new setup. */
export const LISTENER_STAYS_MS = 60_000;

/** The same on the side of whoever went quiet, longer than the listener's, so
 * a listener never counts on a connection that the other side closed. */
export const TALKER_STAYS_MS = 75_000;

/** The answer `sdp`, saying that this device keeps the connection open for a
 * while once it goes quiet. An older device passes over the line. */
export const stayingOpen = (sdp: string): string => `${sdp}${STAYS}`;

/** An answer as it came: its own `sdp`, and whether the device that sent it
 * `stays` once it goes quiet. */
export function answered(sdp: string): { sdp: string; stays: boolean } {
  return { sdp: sdp.replace(STAYS, ''), stays: sdp.includes(STAYS) };
}
