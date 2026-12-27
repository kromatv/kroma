import type { KromaClient } from '@kromatv/client';
import { appLink } from '@kromatv/site-meta';

/** A page of a server: its path there, and the address this device reaches the
 *  server at. */
export interface ServerPage {
  origin: string;
  path: string;
}

/** The link that opens `page` in the KROMA app for whoever it is sent to. It
 *  names the server by the address that works away from home, when it has one. */
export async function shareableLink(
  client: Pick<KromaClient, 'server'>,
  { origin, path }: ServerPage,
): Promise<string> {
  const { url } = await client.server.address().catch(() => ({ url: null }));
  return appLink(`${url ?? origin}${path}`);
}
