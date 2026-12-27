import * as FileSystem from 'expo-file-system/legacy';
import { makeFolder, readWhole, writeWhole } from './whole-file';

/** A text file on the phone that grows by what is added to its end, so a small
 *  change to a large one is a small write. */
export interface LogFile {
  /** The whole text, or null when there is no file. */
  read(): Promise<string | null>;
  append(text: string): Promise<void>;
  /** Puts `text` in place of everything, whole or not at all. */
  replace(text: string): Promise<void>;
}

/** The file `<folder><name>.log`. */
export function logFile(folder: string, name: string): LogFile {
  const file = `${folder}${name}.log`;
  let folderMade: Promise<void> | undefined;
  return {
    read: () => readWhole(folder, `${name}.log`).catch(() => null),
    async append(text) {
      folderMade ??= makeFolder(folder);
      await folderMade;
      await FileSystem.writeAsStringAsync(file, text, { append: true });
    },
    replace: (text) => writeWhole(folder, `${name}.log`, text),
  };
}
