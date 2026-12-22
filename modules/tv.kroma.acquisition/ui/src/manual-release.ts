import type { ManualAddBody, ManualReleaseView } from './schemas';
import { unitTag } from './unit-tag';

function kindOf(release: ManualReleaseView): 'season' | 'episode' | 'movie' {
  if (release.fullSeason) {
    return 'season';
  }
  return release.episode === null ? 'movie' : 'episode';
}

/** The grab of a release a free search found. Its name has already been parsed,
 *  so the kind and the numbers are the ones it carries. */
export function grabBody(release: ManualReleaseView): ManualAddBody {
  const kind = kindOf(release);
  return {
    magnetOrUrl: release.downloadUrl ?? release.detailsUrl ?? '',
    protocol: release.protocol,
    releaseTitle: release.title,
    kind,
    title: release.parsedTitle || null,
    year: release.year,
    season: kind === 'movie' ? null : release.season,
    episode: kind === 'episode' ? release.episode : null,
    tmdbId: null,
    onlyFiles: null,
    detailsUrl: release.detailsUrl,
  };
}

/** The season or episode its name parsed to, null for one read as a film. */
export function parsedUnit(release: ManualReleaseView): string | null {
  if (release.season === null) {
    return null;
  }
  return unitTag(release.season, release.fullSeason ? null : release.episode);
}
