/** The films of the page's KROMA: open films of the Blender Studio, as long as they really are. */
export const FILMS = [
  { id: 'cosmos-laundromat', title: 'Cosmos Laundromat', year: 2015, minutes: 12 },
  { id: 'spring', title: 'Spring', year: 2019, minutes: 8 },
  { id: 'sprite-fright', title: 'Sprite Fright', year: 2021, minutes: 11 },
  { id: 'charge', title: 'Charge', year: 2022, minutes: 5 },
  { id: 'wing-it', title: 'WING IT!', year: 2023, minutes: 4 },
  { id: 'sintel', title: 'Sintel', year: 2010, minutes: 15 },
  { id: 'big-buck-bunny', title: 'Big Buck Bunny', year: 2008, minutes: 10 },
  { id: 'elephants-dream', title: 'Elephants Dream', year: 2006, minutes: 11 },
  { id: 'tears-of-steel', title: 'Tears of Steel', year: 2012, minutes: 12 },
  { id: 'coffee-run', title: 'Coffee Run', year: 2020, minutes: 3 },
] as const;

export type Film = (typeof FILMS)[number];
export type FilmId = Film['id'];

/** The films whose menu a reader opens on the page. */
export const MENU_FILMS = FILMS.slice(0, 5);

export function filmOf(id: FilmId): Film {
  return FILMS.reduce<Film>((found, film) => (film.id === id ? film : found), FILMS[0]);
}

/** The films of at most this many minutes, as the module's row finds them. */
export function filmsWithin(minutes: number): readonly Film[] {
  return FILMS.filter((film) => film.minutes <= minutes);
}
