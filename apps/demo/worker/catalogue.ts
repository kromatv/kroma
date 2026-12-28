import { WorkerEntrypoint } from 'cloudflare:workers';

/** Where KROMA's own modules are listed, the one address a copy can reach. */
export const CATALOGUE_HOST = 'modules.kroma.tv';

/** Reads the list of KROMA's modules for a copy: an address and nothing else goes out. */
export class Catalogue extends WorkerEntrypoint {
  override async fetch(request: Request): Promise<Response> {
    const { hostname, pathname } = new URL(request.url);
    if (hostname !== CATALOGUE_HOST || request.method !== 'GET') {
      return new Response(null, { status: 403 });
    }
    return fetch(`https://${CATALOGUE_HOST}${pathname}`);
  }
}
