import { readFileSync } from 'node:fs';
import { type ModuleShape, shapeOf } from '@kromatv/ui/vite/module-shape';
import type { Plugin } from 'vite';
import { sendNames } from './send-names.ts';

const SOURCE = /\.tsx?$/;
const INSTALLED = /\/node_modules\//;

const isSource = (file: string) => SOURCE.test(file) && !INSTALLED.test(file);

/** What each source file exports, read once until `forget` hears of a save. */
function shapesOnDisk() {
  const shapes = new Map<string, ModuleShape>();
  return {
    forget: (file: string): void => {
      shapes.delete(file);
    },
    shape: (file: string): ModuleShape => {
      const read = shapes.get(file) ?? shapeOf(readFileSync(file, 'utf8'), file);
      shapes.set(file, read);
      return read;
    },
  };
}

/**
 * On a dev server, sends an import straight to the file that declares each
 * name. A page that takes one button from `@kromatv/ui/kit` otherwise loads
 * every component of the kit, a request each, which a build never does.
 */
export function directImports(): Plugin {
  const { shape, forget } = shapesOnDisk();
  return {
    name: 'kroma:direct-imports',
    apply: 'serve',
    enforce: 'post',
    hotUpdate: ({ file }) => forget(file),
    transform: {
      filter: { id: { include: /\.tsx?(?:$|\?)/, exclude: INSTALLED }, code: /\bfrom\b/ },
      async handler(code, id) {
        const resolve = async (specifier: string, from: string) => {
          const found = await this.resolve(specifier, from);
          return found && isSource(found.id) ? found.id : null;
        };
        const io = { shape, resolve, spell: (file: string) => file };
        const sent = await sendNames(io, { code, file: id.replace(/\?.*/s, ''), lang: 'js' });
        for (const file of sent.through) {
          this.addWatchFile(file);
        }
        return { code: sent.code, map: null };
      },
    },
  };
}
