import { vi } from 'vitest';
import { startDirectConnection } from './direct-connection';
import type { DirectConnectionOptions } from './direct-watch';
import { CANONICAL, clientOffering, LAN, network, OFFER } from './direct.fixture';

export const OUR_SERVER = { instanceId: 'srv-1', proofs: { n1: 'a1' } };

export const settle = () => vi.advanceTimersByTimeAsync(0);

/** A started connection over a client offered `offer`, with the servers of `hosts` on the network. */
export function watch(
  offer = OFFER,
  options: Partial<DirectConnectionOptions> & { hosts?: Parameters<typeof network>[0] } = {},
) {
  const { client, calls } = clientOffering(offer);
  const lan = network(options.hosts ?? { [LAN]: OUR_SERVER });
  const onChange = vi.fn();
  const connection = startDirectConnection(client, { fetch: lan.fetch, onChange, ...options });
  const offersAsked = () =>
    calls.filter((call) => call.url === `${CANONICAL}/api/server/direct`).length;
  return { client, connection, lan, onChange, offersAsked };
}
