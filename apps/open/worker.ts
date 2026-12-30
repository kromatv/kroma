import { type KeptFiles, keptFile } from '@kromatv/site-kit/kept-files';

interface Env {
  KEPT_FILES: KeptFiles;
}

/** What the built page does not have: a file of another version of it, or nothing. */
export default {
  fetch(request: Request, { KEPT_FILES }: Env): Promise<Response> {
    return keptFile(new URL(request.url).pathname, KEPT_FILES);
  },
};
