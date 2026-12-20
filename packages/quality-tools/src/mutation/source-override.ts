import fsp from 'node:fs/promises';

export interface SourceOverride {
  set(file: string, text: string | null): void;
  restore(): void;
}

interface Active {
  file: string;
  text: string;
}

/**
 * Serves `text` in place of one file's content to everything in this process
 * that reads it through `fs/promises`, which is how Vite loads a module, so a
 * mutant is tested without writing it to disk.
 */
export function overrideSource(): SourceOverride {
  const original = fsp.readFile;
  let active: Active | null = null;
  const read = (...args: unknown[]): unknown =>
    active !== null && String(args[0]) === active.file
      ? Promise.resolve(active.text)
      : Reflect.apply(original, fsp, args);
  Reflect.set(fsp, 'readFile', read);
  return {
    set: (file, text) => {
      active = text === null ? null : { file, text };
    },
    restore: () => {
      Reflect.set(fsp, 'readFile', original);
    },
  };
}
