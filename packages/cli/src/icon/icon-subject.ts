import type { Project } from '../project';
import { checkIcon, readIconFile, writeIconFile } from './icon-file';

/** The icon a studio is open on: a module's, or, with no `id`, one that no file
 *  holds yet. `write` throws on an icon a registry would refuse. */
export interface IconSubject {
  id: string | null;
  name: string;
  tagline: string;
  read: () => string | null;
  write: (svg: string) => void;
}

/** The `icon.svg` of a module. */
export function moduleIcon({ dir, manifest }: Pick<Project, 'dir' | 'manifest'>): IconSubject {
  return {
    id: manifest.id,
    name: manifest.name,
    tagline: manifest.description ?? '',
    read: () => readIconFile(dir),
    write: (svg) => writeIconFile(dir, svg),
  };
}

/** An icon with no module. It lasts as long as the studio does, so the page can
 *  be reloaded, and is kept by downloading it. */
export function looseIcon(): IconSubject {
  let held: string | null = null;
  return {
    id: null,
    name: 'New icon',
    tagline: '',
    read: () => held,
    write: (svg) => {
      checkIcon(svg);
      held = svg;
    },
  };
}
