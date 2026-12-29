import { z } from 'zod';
import type { RequestContext } from '../../core/client';
import { AdminFsList } from '../admin';
import { LibraryId } from '../media';
import { AdminLibrary, type LibraryBody, type LibraryPatch } from './schemas';

const Libraries = z.object({
  libraries: z.array(AdminLibrary),
  languages: z.array(z.string()).default([]),
});
const LibraryCreated = z.object({ id: LibraryId });

/** Admin library management: folders, scans, and the server-side folder picker. */
export default function libraryApi(ctx: RequestContext) {
  return {
    /** The libraries, and the `languages` one can show its titles in. */
    list: () => ctx.get('/admin/libraries', Libraries),

    create: (body: LibraryBody) => ctx.post('/admin/libraries', LibraryCreated, { body }),

    update: (id: LibraryId, patch: LibraryPatch) =>
      ctx.patch('/admin/libraries/:id', { params: { id }, body: patch }),

    delete: (id: LibraryId) => ctx.delete('/admin/libraries/:id', { params: { id } }),

    scan: (id: LibraryId) => ctx.post('/admin/libraries/:id/scan', { params: { id } }),

    /** Without a `path`, the roots: a NAS's volumes, or `/`. */
    browse: (path?: string) => ctx.get('/admin/libraries/browse', AdminFsList, { query: { path } }),
  };
}

declare module '../../core/client' {
  interface Domains {
    library: ReturnType<typeof libraryApi>;
  }
}
