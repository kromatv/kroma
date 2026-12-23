import { quietly } from '@kromatv/relay-grant';
import { relayStore } from '../fleet/relay-store';
import { type NamesEnv, namesOf } from './names';

/** Has `relay.<zone>` lead to every relay in use, for whoever watches them from outside. No
 *  server is found by it. */
export async function leadToRelays(env: NamesEnv, now: number): Promise<void> {
  const ips = await relayStore(env.PLUS_DB).ips(now);
  const names = namesOf(env);
  if (names && ips.length > 0) {
    await quietly('plus.names', names.zone.lead(`relay.${names.domain}`, ips));
  }
}
