import * as FileSystem from 'expo-file-system/legacy';
import type { z } from 'zod';
import { writeWhole } from './whole-file';

/** A JSON document on the phone. `read` answers null for a file that is
 *  missing, unreadable, or written by a build that kept another shape. A write
 *  lands whole or not at all. */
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
  return {
    async read() {
      try {
        const parsed = schema.safeParse(JSON.parse(await FileSystem.readAsStringAsync(file)));
        return parsed.success ? parsed.data : null;
      } catch {
        return null;
      }
    },
    write: (value) => writeWhole(folder, `${name}.json`, JSON.stringify(value)),
  };
}
