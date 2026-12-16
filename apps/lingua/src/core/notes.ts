import { z } from 'zod';

const Notes = z.record(z.string(), z.string());

/** The notes of a project's `notes.json`, by what they are about: a key, a prefix ending in a dot, or `*`. */
export function parseNotes(text: string | undefined): ReadonlyMap<string, string> {
  if (text === undefined) {
    return new Map();
  }
  try {
    const { $schema: _pointer, ...notes } = Notes.parse(JSON.parse(text));
    return new Map(Object.entries(notes));
  } catch {
    return new Map();
  }
}
