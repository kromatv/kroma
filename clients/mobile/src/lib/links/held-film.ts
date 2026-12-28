import { createHeld } from './held';

const FILM_FILE = /^file:\/\/.*\/([^/]+\.kmov)$/i;

/** The name of the `.kmov` at `address`, as the person reads it in Files. Null
 *  when it is the address of anything else. */
export function filmNamed(address: string): string | null {
  const name = FILM_FILE.exec(address)?.[1];
  return name ? decodeURIComponent(name).normalize() : null;
}

const film = createHeld<string>();

/** Keeps the name of the film opened in Files until the app can play it. */
export const holdFilm = film.hold;

/** The film waiting to be played. */
export const useHeldFilm = film.use;
