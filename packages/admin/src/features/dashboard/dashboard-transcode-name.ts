import type { LiveTranscode } from '@kromatv/client/admin';
import type { Translate } from '@kromatv/i18n';

type Titles = Pick<LiveTranscode, 'title' | 'showTitle' | 'season' | 'episode'>;

/** The film, or the series and its episode, that `s` is a conversion of. */
export function transcodeName(s: Titles, t: Translate): string {
  const name = s.showTitle ?? s.title;
  if (!name) {
    return t('admin.tcUnknownTitle');
  }
  if (s.season == null) {
    return name;
  }
  return `${name} · ${t('admin.episodeShort', { season: s.season, episode: s.episode ?? '' })}`;
}
