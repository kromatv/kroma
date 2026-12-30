import { FILES, type KeptFiles, keptFile } from '@kromatv/site-kit/kept-files';

interface Env {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  KEPT_FILES: KeptFiles;
}

/** What the build does not have: a file of another version of it, or a page of the workbench,
 *  which Cloudflare answers with the one document there is. */
export default {
  fetch(request: Request, { ASSETS, KEPT_FILES }: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    return pathname.startsWith(FILES) ? keptFile(pathname, KEPT_FILES) : ASSETS.fetch(request);
  },
};
