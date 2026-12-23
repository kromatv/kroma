import type { Answer, Desk } from '../desk';
import type { Licence } from '../standing';
import { hostOf } from './host';
import { domainIn, leadsTo } from './own-domain';

/** What a server asks to be reached by, null for no domain any more. */
interface Asked {
  server: string;
  domain: string | null;
}

const refused = (status: 409 | 503, error: string): Answer => ({ status, body: { error } });

async function refusal(zone: string, { name }: Licence, asked: Asked): Promise<Answer | null> {
  if (asked.domain === null) {
    return null;
  }
  const host = name === null ? await hostOf(asked.server, zone) : `${name}.${zone}`;
  const isLed = await leadsTo(asked.domain, host);
  if (isLed === null) {
    return refused(503, 'dns-silent');
  }
  return isLed ? null : refused(409, 'domain-elsewhere');
}

/** Has the server of `licence` answer at a domain of its owner's too, or no longer for null.
 *  Only one that already leads to the server is taken, so nobody attaches the domain of
 *  somebody else. Answers what to tell the server when it may not. */
export async function attach(
  { store, network }: Desk,
  licence: Licence,
  { server, domain: typed }: Asked,
): Promise<Answer | null> {
  const domain = typed && domainIn(typed);
  if (typed !== null && !domain) {
    return refused(409, 'domain-invalid');
  }
  const refusing = await refusal(network.zone, licence, { server, domain });
  if (!refusing) {
    await store.attach(licence.id, domain);
  }
  return refusing;
}
