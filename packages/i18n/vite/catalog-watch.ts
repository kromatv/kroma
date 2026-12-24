import type { ViteDevServer } from 'vite';
import type { Catalog } from '../src/types.ts';
import type { CatalogIndex } from './catalog-index.ts';
import { SAVED_EVENT } from './catalog-module.ts';
import { readCatalog } from './folder.ts';
import { modulesNaming, modulesReading } from './virtual-modules.ts';

function forget(server: ViteDevServer, ids: readonly string[]): void {
  for (const id of ids) {
    const served = server.moduleGraph.getModuleById(id);
    if (served) {
      server.moduleGraph.invalidateModule(served);
    }
  }
}

export interface CatalogWatch {
  index: CatalogIndex;
  onSave: () => void;
}

function onMoved(file: string, server: ViteDevServer, { index, onSave }: CatalogWatch): void {
  if (!index.holds(file)) {
    return;
  }
  index.rescan();
  const at = index.catalogAt(file);
  if (at) {
    forget(server, modulesNaming(at.file));
  }
  onSave();
}

function onChanged(file: string, server: ViteDevServer, { index, onSave }: CatalogWatch): void {
  if (index.isProject(file)) {
    index.rescan();
    return;
  }
  const at = index.catalogAt(file);
  if (at) {
    forget(server, modulesReading(at.file));
    index.reread(at);
    onSave();
  }
}

/** Keeps the index, and the modules served from it, in step with the folder
 *  while the dev server runs. */
export function watchCatalogs(server: ViteDevServer, watch: CatalogWatch): void {
  server.watcher.add(watch.index.root);
  server.watcher.on('add', (file) => onMoved(file, server, watch));
  server.watcher.on('unlink', (file) => onMoved(file, server, watch));
  server.watcher.on('change', (file) => onChanged(file, server, watch));
}

function parsed(read: () => Catalog): Catalog | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

/** Sends a saved catalog to the page as it now reads, and claims the update:
 *  nothing that imports it accepts one, so Vite would reload the page. A file
 *  that is not a catalog, or does not parse halfway through an edit, is left to
 *  Vite. */
export function sendSaved(
  file: string,
  server: Pick<ViteDevServer, 'ws'>,
  index: CatalogIndex,
): [] | undefined {
  const at = index.catalogAt(file);
  const catalog = at ? parsed(() => readCatalog(index.root, at)) : undefined;
  if (!at || !catalog) {
    return undefined;
  }
  server.ws.send({
    type: 'custom',
    event: SAVED_EVENT,
    data: { file: at.file, locale: at.locale, catalog },
  });
  return [];
}
