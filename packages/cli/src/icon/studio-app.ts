import { type Desk, SavedIcon } from '@kromatv/icon-studio';
import { Hono, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { messageOf } from '../message-of';
import type { Project } from '../project';
import { readIconFile, writeIconFile } from './icon-file';

const BODY_MAX_BYTES = 256 * 1024;
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/** What the studio serves: one module's icon, the Tabler icons as JSON and the
 *  page that edits them. */
export interface StudioParts {
  project: Pick<Project, 'dir' | 'manifest'>;
  server: string | null;
  tabler: () => Promise<string>;
  page: (request: Request) => Promise<Response>;
}

function deskOf({ project, server }: StudioParts): Desk {
  const { id, name, description } = project.manifest;
  return { id, name, tagline: description ?? '', svg: readIconFile(project.dir), server };
}

const localhostOnly: MiddlewareHandler = async (c, next) => {
  if (!LOOPBACK.has(new URL(c.req.url).hostname)) {
    return c.json({ error: 'the icon studio answers on localhost only' }, 403);
  }
  await next();
  return undefined;
};

/** The studio's HTTP side. It writes a file on this machine, so it answers only
 *  pages of its own: a page of another site can neither name this host nor send
 *  it JSON. */
export function studioApp(parts: StudioParts): Hono {
  const app = new Hono();
  app.use(localhostOnly);
  app.get('/api/desk', (c) => c.json(deskOf(parts)));
  app.get('/tabler.json', async (c) =>
    c.body(await parts.tabler(), 200, { 'content-type': 'application/json' }),
  );
  app.put('/api/icon', bodyLimit({ maxSize: BODY_MAX_BYTES }), async (c) => {
    if (!c.req.header('content-type')?.startsWith('application/json')) {
      return c.json({ error: 'send the icon as JSON' }, 415);
    }
    const saved = SavedIcon.safeParse(await c.req.json().catch(() => null));
    if (!saved.success) {
      return c.json({ error: 'not an icon' }, 400);
    }
    try {
      writeIconFile(parts.project.dir, saved.data.svg);
      return c.json({ saved: true });
    } catch (error) {
      return c.json({ error: messageOf(error) }, 422);
    }
  });
  app.get('*', (c) => parts.page(c.req.raw));
  return app;
}
