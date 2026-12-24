import * as FileSystem from 'expo-file-system/legacy';

/** Creates `folder` when it is not there yet. */
export function makeFolder(folder: string): Promise<void> {
  return FileSystem.makeDirectoryAsync(folder, { intermediates: true }).catch(() => undefined);
}

/** Writes `<folder><name>` whole or not at all: the text goes to a draft beside
 *  the file, then takes its place. */
export async function writeWhole(folder: string, name: string, text: string): Promise<void> {
  const draft = `${folder}draft.${name}`;
  await makeFolder(folder);
  await FileSystem.writeAsStringAsync(draft, text);
  await FileSystem.moveAsync({ from: draft, to: `${folder}${name}` });
}
