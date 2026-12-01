import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sdkOf } from '../commands/i18n';
import type { Project } from '../project';
import { describesRoutes, readApiTable } from './api-table';
import { clientSource } from './client-source';

/** Where a module's generated client lives in its front end. */
export const API_CLIENT = 'src/api.gen.ts';

/** Brings `ui/src/api.gen.ts` in line with the routes the module's server
 *  declares, for a module with a front end whose server is on the `kroma`
 *  crate. Returns the path when the file changed. */
export async function writeApiClient(project: Project, targetDir: string): Promise<string | null> {
  if (!project.ui || !describesRoutes(project)) {
    return null;
  }
  const table = await readApiTable(project, targetDir);
  if (table.routes.length === 0) {
    return null;
  }
  const path = join(project.ui.dir, API_CLIENT);
  const source = clientSource(table, sdkOf(project));
  if (existsSync(path) && readFileSync(path, 'utf8') === source) {
    return null;
  }
  writeFileSync(path, source);
  return path;
}
