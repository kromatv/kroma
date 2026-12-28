import { compareTitles, type Sortable } from './browse';
import { hueFromString } from '../format/format';
import { eachGenre, genreSlug } from './genre';

function byGenre<T extends Sortable>(items: readonly T[]): Map<string, [T, ...T[]]> {
  const lists = new Map<string, [T, ...T[]]>();
  for (const item of items) {
    eachGenre(item.metadata, (slug) => {
      const list = lists.get(slug);
      if (list) {
        list.push(item);
      } else {
        lists.set(slug, [item]);
      }
    });
  }
  return lists;
}

/** Per-genre showcase pick, keyed by genre slug: a highly-rated title with
 * real backdrop art to front each genre card. Scarcest genres are assigned
 * first and every genre takes its best title whose picture is not yet used, so
 * two cards only ever share art when a genre has no other picture left. Deterministic
 * across renders. Genres whose titles have no backdrop at all are simply
 * absent from the map. */
export function genreShowcases<T extends Sortable>(items: readonly T[]): Map<string, T> {
  const illustrated = items.filter((item) => item.metadata?.backdropUrl);
  const scarcestFirst = [...byGenre(illustrated)].sort(
    ([aSlug, a], [bSlug, b]) => a.length - b.length || aSlug.localeCompare(bSlug),
  );
  const byRating = compareTitles('rating');
  const used = new Set<string | null | undefined>();
  const seen = (item: T) => Number(used.has(item.metadata?.backdropUrl));
  const compare = (a: T, b: T) => seen(a) - seen(b) || byRating(a, b);
  const picks = new Map<string, T>();
  for (const [slug, list] of scarcestFirst) {
    const pick = list.reduce((best, it) => (compare(it, best) < 0 ? it : best), list[0]);
    picks.set(slug, pick);
    used.add(pick.metadata?.backdropUrl);
  }
  return picks;
}

/** The title that fronts each genre, as {@link genreShowcases} picks them. They
 * are picked when the first one is asked for, so a page whose genres are behind
 * a button does not wait for them. */
export function genreShowcaseOf<T extends Sortable>(
  items: readonly T[],
): (slug: string) => T | undefined {
  let picks: Map<string, T> | undefined;
  return (slug) => {
    picks ??= genreShowcases(items);
    return picks.get(slug);
  };
}

/** By slug, so a genre keeps its colour in every language. */
const GENRE_HUES: Readonly<Record<string, number>> = {
  action: 12,
  'action-adventure': 225,
  western: 28,
  history: 36,
  comedy: 46,
  reality: 60,
  war: 75,
  'war-politics': 185,
  family: 90,
  kids: 105,
  documentary: 125,
  adventure: 150,
  animation: 172,
  'science-fiction': 195,
  'sci-fi-fantasy': 208,
  'tv-movie': 218,
  thriller: 232,
  mystery: 252,
  drama: 268,
  fantasy: 285,
  soap: 300,
  music: 315,
  romance: 335,
  crime: 348,
  horror: 358,
};

/** The stable hue (0-359) for a genre, named or slugged: curated for the
 * genres TMDB publishes, hashed for anything else, so every genre always gets
 * the same colour whatever it was called when it reached us. */
export function genreHue(nameOrSlug: string): number {
  const slug = genreSlug(nameOrSlug);
  return GENRE_HUES[slug] ?? hueFromString(slug);
}

/** Deterministic two-stop gradient for a genre card (same shape `posterColors`
 * has for items). Comma-form hsl() so legacy TV engines parse it too. */
export function genreColors(name: string): [string, string] {
  const hue = genreHue(name);
  return [`hsl(${hue}, 45%, 32%)`, `hsl(${(hue + 30) % 360}, 60%, 12%)`];
}

/** The genre's vivid accent colour (caption bar / highlights). */
export function genreAccent(name: string): `hsl(${string})` {
  return `hsl(${genreHue(name)}, 82%, 62%)`;
}

/** Layered CSS background for the caption scrim on a genre card: a glow in the
 * genre's hue rising from the caption corner over a neutral legibility scrim,
 * so the artwork above keeps its true colours. Legacy-safe syntax. */
export function genreTint(name: string): string {
  const hue = genreHue(name);
  return (
    `radial-gradient(130% 96% at 10% 106%, hsla(${hue}, 78%, 34%, 0.62), hsla(${hue}, 78%, 34%, 0) 58%), ` +
    'linear-gradient(to top, rgba(7, 8, 11, 0.88), rgba(7, 8, 11, 0.34) 38%, rgba(7, 8, 11, 0.04) 68%)'
  );
}

/** The genre's own dark colour, thin enough to leave the picture under it readable. */
export function genreWash(name: string): string {
  return `hsla(${genreHue(name)}, 58%, 20%, 0.3)`;
}

/** The ground of the words at the foot of a genre tile, laid over `genreWash`: the
 *  genre's own dark colour, gone at the top of its box, so white reads over any
 *  picture. The words end at 72% of the box. Legacy-safe syntax. */
export function genreScrim(name: string): string {
  const deep = `${genreHue(name)}, 58%, 20%`;
  return `linear-gradient(to top, hsla(${deep}, 0.96), hsla(${deep}, 0.88) 40%, hsla(${deep}, 0.74) 72%, hsla(${deep}, 0))`;
}
