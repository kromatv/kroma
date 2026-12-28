import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { getMimeType } from 'hono/utils/mime';
import { createServer } from 'vite';
import { CLI_ROOT } from '../scaffold/versions';

/** The studio's page and the Tabler icons, wherever this CLI came from. */
export interface StudioFiles {
  tabler: () => Promise<string>;
  page: (request: Request) => Promise<Response>;
  close: () => Promise<void>;
}

const SOURCE_PORT = 4142;

const isFile = (path: string) => existsSync(path) && statSync(path).isFile();

/** The studio as the published SDK holds it: built, in `dir`. */
export function builtStudio(dir: string): StudioFiles {
  return {
    tabler: async () => readFileSync(join(dir, 'tabler.json'), 'utf8'),
    page: async (request) => {
      const { pathname } = new URL(request.url);
      const path = resolve(dir, `.${pathname === '/' ? '/index.html' : decodeURI(pathname)}`);
      if (!path.startsWith(dir + sep) || !isFile(path)) {
        return new Response('not found', { status: 404 });
      }
      return new Response(new Uint8Array(readFileSync(path)), {
        headers: { 'content-type': getMimeType(path) ?? 'application/octet-stream' },
      });
    },
    close: async () => undefined,
  };
}

async function serveSource(dir: string) {
  const vite = await createServer({
    root: dir,
    configFile: join(dir, 'vite.config.ts'),
    logLevel: 'warn',
    server: { host: '127.0.0.1', port: SOURCE_PORT },
  });
  await vite.listen();
  return vite;
}

/** The studio inside the KROMA repository: Vite serves its source in `dir`, from
 *  the first request on. */
export function sourceStudio(dir: string): StudioFiles {
  let starting: ReturnType<typeof serveSource> | undefined;
  return {
    tabler: async () => {
      const { tablerFromPackage } = await import('@kromatv/icon-studio/tabler-files');
      return JSON.stringify(tablerFromPackage());
    },
    page: async (request) => {
      if (request.headers.has('upgrade')) {
        return new Response('Vite takes its socket itself', { status: 426 });
      }
      starting ??= serveSource(dir);
      const { pathname, search } = new URL(request.url);
      const page = new URL('/', (await starting).resolvedUrls?.local[0]);
      page.pathname = pathname;
      page.search = search;
      return fetch(page, { headers: request.headers });
    },
    close: async () => (await starting)?.close(),
  };
}

export function studioFiles(root = CLI_ROOT): StudioFiles {
  const built = join(root, 'studio');
  return existsSync(built) ? builtStudio(built) : sourceStudio(join(root, '..', 'icon-studio'));
}
