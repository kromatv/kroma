import type { LiveTranscode } from '@kromatv/client/admin';
import type { Translate } from '@kromatv/i18n';

type Titles = Pick<LiveTranscode, 'title' | 'showTitle' | 'season' | 'episode'>;

/** The film, or the series and its episode, that `s` is a conversion of. */
export function transcodeName(s: Titles, t: Translate): string {
  const { showTitle, title, season, episode } = s;
  const name = showTitle ?? title;
  if (!name) {
    return t('admin.tcUnknownTitle');
  }
  return season == null || episode == null
    ? name
    : `${name} · ${t('admin.episodeShort', { season, episode })}`;
}
