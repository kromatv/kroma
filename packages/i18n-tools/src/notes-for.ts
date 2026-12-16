/** The note every message carries: the product, its tone, its glossary. */
export const EVERYWHERE = '*';

function concerns(about: string, key: string): boolean {
  if (about === EVERYWHERE || about === key) {
    return true;
  }
  return about.endsWith('.') && key.startsWith(about);
}

function breadth(about: string): number {
  return about === EVERYWHERE ? -1 : about.length;
}

/** Every note about the message `key`, from notes kept by what they are about (a key, a prefix
 *  ending in a dot, or {@link EVERYWHERE}): the widest first and its own last. */
export function notesFor(notes: ReadonlyMap<string, string>, key: string): string[] {
  return [...notes]
    .filter(([about]) => concerns(about, key))
    .sort(([a], [b]) => breadth(a) - breadth(b))
    .map(([, note]) => note);
}
