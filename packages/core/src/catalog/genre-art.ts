import { compareTitles, type Sortable } from './browse';
import { hueFromString } from '../format/format';
import { genreSlug, genreSlugs } from './genre';

function byGenre<T extends Sortable>(items: readonly T[]): Map<string, [T, ...T[]]> {
  const lists = new Map<string, [T, ...T[]]>();
  for (const item of items) {
    for (const slug of genreSlugs(item.metadata)) {
      const list = lists.get(slug);
      if (list) {
        list.push(item);
      } else {
        lists.set(slug, [item]);
      }
    }
  }
  return lists;
}

/** Per-genre showcase pick, keyed by genre slug: a highly-rated title with
 * real backdrop art to front each genre card. Scarcest genres are assigned
 * first and every genre takes its best not-yet-used title, so two cards only
 * ever share art when a genre has no unused candidate left. Deterministic
 * across renders. Genres whose titles have no backdrop at all are simply
 * absent from the map. */
export function genreShowcases<T extends Sortable>(items: readonly T[]): Map<string, T> {
  const illustrated = items.filter((item) => item.metadata?.backdropUrl);
  const scarcestFirst = [...byGenre(illustrated)].sort(
    ([aSlug, a], [bSlug, b]) => a.length - b.length || aSlug.localeCompare(bSlug),
  );
  const byRating = compareTitles('rating');
  const used = new Set<T>();
  const compare = (a: T, b: T) => Number(used.has(a)) - Number(used.has(b)) || byRating(a, b);
  const picks = new Map<string, T>();
  for (const [slug, list] of scarcestFirst) {
    const pick = list.reduce((best, it) => (compare(it, best) < 0 ? it : best), list[0]);
    picks.set(slug, pick);
    used.add(pick);
  }
  return picks;
}

/** By slug, so a genre keeps its colour in every language. */
const GENRE_HUES: Readonly<Record<string, number>> = {
  action: 12,
  'action-adventure': 20,
  western: 28,
  history: 36,
  comedy: 46,
  reality: 60,
  war: 75,
  'war-politics': 75,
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

/** The scrim over the picture of a short genre tile, whose words run from its
 *  start: the genre's own dark colour, thinning past the words, which end at 86% of the
 *  line, so white reads over any picture.
 *  Written left to right. Legacy-safe syntax. */
export function genreScrim(name: string): string {
  const deep = `${genreHue(name)}, 48%, 17%`;
  return `linear-gradient(to right, hsla(${deep}, 0.95), hsla(${deep}, 0.84) 60%, hsla(${deep}, 0.72) 86%, hsla(${deep}, 0.3))`;
}
