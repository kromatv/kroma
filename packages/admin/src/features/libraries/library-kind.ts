/** Library kind as accepted by the create/update API: `""` = Auto. */
export type LibKind = '' | 'movies' | 'shows' | 'mixed';

/** Accepts both the legacy `film`/`tv` kinds and the current `movies`/`shows`. */
export function normalizeLibKind(kind: string): LibKind {
  if (kind === 'shows' || kind === 'tv') {
    return 'shows';
  }
  if (kind === 'movies' || kind === 'film') {
    return 'movies';
  }
  if (kind === 'mixed') {
    return 'mixed';
  }
  return '';
}
