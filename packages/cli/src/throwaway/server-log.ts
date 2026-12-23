import { stripVTControlCharacters } from 'node:util';

/** Whether a line of the server's log is worth the terminal. */
export type Shows = (line: string) => boolean;

/** Every line, for `kroma dev --server-logs`. */
export const EVERY_LINE: Shows = () => true;

/** What someone writing the module `id` reads: the module's own lines, what
 *  the server warns of that names it, and every error. */
export function linesAbout(id: string): Shows {
  return (line) => {
    const plain = stripVTControlCharacters(line);
    const warnsOfIt = /\bWARN\b/.test(plain) && plain.includes(id);
    return plain.startsWith(`[${id}]`) || warnsOfIt || /\bERROR\b|\bpanicked at\b/.test(plain);
  };
}
