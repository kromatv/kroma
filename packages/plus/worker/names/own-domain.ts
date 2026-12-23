import { z } from 'zod';

const RESOLVER = 'https://cloudflare-dns.com/dns-query';
const TIMEOUT_MS = 10_000;
const MAX_LENGTH = 253;
const CNAME = 5;
/** What a resolver says when a domain is there, and when it is not. */
const SAID = new Set([0, 3]);

const SHAPE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.){2,}[a-z][a-z0-9-]{0,61}[a-z0-9]$/;

const Resolved = z.object({
  Status: z.number(),
  Answer: z.array(z.object({ type: z.number(), data: z.string() })).default([]),
});

const bare = (host: string) => host.toLowerCase().replace(/\.$/, '');

/** The domain in what somebody typed or pasted, in the letters DNS has for it, or null when
 *  there is none that a server could be reached by. */
export function domainIn(text: string): string | null {
  const address = text.includes('://') ? text : `https://${text}`;
  const domain = URL.canParse(address) ? bare(new URL(address).hostname) : '';
  return domain.length <= MAX_LENGTH && SHAPE.test(domain) ? domain : null;
}

/** Whether a CNAME record leads `domain` to `host`, null when DNS did not say. Whoever may get
 *  a certificate for `host` is then written in its records for `domain` as well. */
export async function leadsTo(domain: string, host: string): Promise<boolean | null> {
  const asked = new URLSearchParams({ name: domain, type: 'A' });
  try {
    const response = await fetch(`${RESOLVER}?${asked}`, {
      headers: { accept: 'application/dns-json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const { Status, Answer } = Resolved.parse(await response.json());
    const isLed = Answer.some(({ type, data }) => type === CNAME && bare(data) === host);
    return isLed || (SAID.has(Status) ? false : null);
  } catch {
    return null;
  }
}
