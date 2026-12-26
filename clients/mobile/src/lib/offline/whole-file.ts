import * as FileSystem from 'expo-file-system/legacy';

const turns = new Map<string, Promise<unknown>>();

const ignore = () => undefined;

const draftOf = (folder: string, name: string) => `${folder}${draftName(name)}`;

/** The name of the draft {@link writeWhole} writes beside `name`. */
export const draftName = (name: string) => `draft.${name}`;

async function textOf(file: string): Promise<string | null> {
  const { exists } = await FileSystem.getInfoAsync(file);
  return exists ? FileSystem.readAsStringAsync(file) : null;
}

/** Creates `folder` when it is not there yet. */
export function makeFolder(folder: string): Promise<void> {
  return FileSystem.makeDirectoryAsync(folder, { intermediates: true }).catch(ignore);
}

async function replace(folder: string, name: string, text: string): Promise<void> {
  const draft = draftOf(folder, name);
  await makeFolder(folder);
  await FileSystem.writeAsStringAsync(draft, text);
  await FileSystem.moveAsync({ from: draft, to: `${folder}${name}` });
}

/** Writes `<folder><name>` whole or not at all: the text goes to a draft beside
 *  the file, then takes its place. Writes of one file land in the order they were
 *  asked. */
export function writeWhole(folder: string, name: string, text: string): Promise<void> {
  const file = `${folder}${name}`;
  const turn = (turns.get(file) ?? Promise.resolve()).then(() => replace(folder, name, text));
  turns.set(file, turn.catch(ignore));
  return turn;
}

/** The text {@link writeWhole} left in `<folder><name>`, null when there is none.
 *  An iPhone removes the old file before it moves the draft, so a draft alone is
 *  the last text written. Rejects when the text is there and cannot be read. */
export async function readWhole(folder: string, name: string): Promise<string | null> {
  const file = `${folder}${name}`;
  await turns.get(file);
  return (await textOf(file)) ?? textOf(draftOf(folder, name));
}
