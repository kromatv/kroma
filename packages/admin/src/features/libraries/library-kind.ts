import type { AdminLibrary } from '@kromatv/client/library';
import type { MessageKey } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';

/** Library kind as accepted by the create/update API: `""` = Auto. */
export type LibKind = '' | 'movies' | 'shows' | 'mixed';

interface KindView {
  icon: IconName;
  label: MessageKey;
}

const VIEW: Readonly<Record<LibKind, KindView>> = {
  '': { icon: 'movie', label: 'admin.typeAuto' },
  movies: { icon: 'movie', label: 'admin.typeMovies' },
  shows: { icon: 'device-tv', label: 'admin.typeShows' },
  mixed: { icon: 'movie', label: 'admin.typeMixed' },
};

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

/** The glyph and the name of what a library holds. */
export function libraryKind({ kind }: Pick<AdminLibrary, 'kind'>): KindView {
  return VIEW[normalizeLibKind(kind)];
}
