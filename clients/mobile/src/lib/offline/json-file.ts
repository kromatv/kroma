import * as FileSystem from 'expo-file-system/legacy';
import type { z } from 'zod';

/** A JSON document on the phone. `read` answers null for a file that is
 *  missing, unreadable, or written by a build that kept another shape. A write
 *  lands whole or not at all: it goes to a draft beside the file, then takes
 *  its place. */
export interface JsonFile<T> {
  read(): Promise<T | null>;
  write(value: T): Promise<void>;
}

/** The file `<folder><name>.json`, read back through `schema`. */
export function jsonFile<S extends z.ZodType>(
  folder: string,
  name: string,
  schema: S,
): JsonFile<z.infer<S>> {
  const file = `${folder}${name}.json`;
  const draft = `${folder}${name}.draft.json`;
  return {
    async read() {
      try {
        const parsed = schema.safeParse(JSON.parse(await FileSystem.readAsStringAsync(file)));
        return parsed.success ? parsed.data : null;
      } catch {
        return null;
      }
    },
    async write(value) {
      await FileSystem.makeDirectoryAsync(folder, { intermediates: true }).catch(() => undefined);
      await FileSystem.writeAsStringAsync(draft, JSON.stringify(value));
      await FileSystem.moveAsync({ from: draft, to: file });
    },
  };
}
