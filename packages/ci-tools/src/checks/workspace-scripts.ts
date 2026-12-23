import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { root } from '../root';

const Root = z.object({ workspaces: z.array(z.string()) });
const Manifest = z.object({
  name: z.string().nonempty(),
  scripts: z.record(z.string(), z.string()).default({}),
});

/** One workspace of the repository, and where it is. */
export interface Workspace {
  name: string;
  dir: string;
}

function directories(): string[] {
  const { workspaces } = Root.parse(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')));
  return workspaces.flatMap((glob) =>
    Array.from(new Bun.Glob(glob).scanSync({ cwd: root, onlyFiles: false })),
  );
}

function workspaceAt(dir: string, script: string): Workspace[] {
  const manifest = join(root, dir, 'package.json');
  if (!existsSync(manifest)) {
    return [];
  }
  const { name, scripts } = Manifest.parse(JSON.parse(readFileSync(manifest, 'utf8')));
  return script in scripts ? [{ name, dir: join(root, dir) }] : [];
}

/** Every workspace that has `script`, by name. */
export function workspacesWith(script: string): Workspace[] {
  return directories()
    .flatMap((dir) => workspaceAt(dir, script))
    .sort((a, b) => a.name.localeCompare(b.name));
}
