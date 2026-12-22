import type { ManualReleaseView } from '@kromatv/module-acquisition/schemas';
import { z } from 'zod';
import { TORRENT } from './protocol';
import type { InspectedTorrent } from './schemas';

/** How much a grab covers. A kind the server has no name for here is a film. */
export const GrabKind = z.enum(['movie', 'season', 'episode']).catch('movie');
export type GrabKind = z.infer<typeof GrabKind>;

/** A release to grab and what its name says it covers, whichever way it came
 *  in: `title` is the parsed one, which the metadata provider can match and a
 *  raw release name cannot. */
export interface ReleaseSource {
  magnet: string;
  protocol: string;
  releaseTitle: string;
  detailsUrl: string | null;
  kind: GrabKind;
  title: string;
  year: number | null;
  season: number | null;
  episodes: number[] | null;
}

function kindOf(season: number | null, episode: number | null): GrabKind {
  if (season === null) {
    return 'movie';
  }
  return episode === null ? 'season' : 'episode';
}

export function sourceFromRelease(release: ManualReleaseView): ReleaseSource {
  const { season, episode } = release;
  return {
    magnet: release.downloadUrl ?? '',
    protocol: release.protocol,
    releaseTitle: release.title,
    detailsUrl: release.detailsUrl,
    kind: kindOf(season, episode),
    title: release.parsedTitle,
    year: release.year,
    season,
    episodes: episode === null ? null : [episode],
  };
}

export function sourceFromTorrent(inspected: InspectedTorrent): ReleaseSource {
  return {
    magnet: inspected.magnet,
    protocol: TORRENT,
    releaseTitle: inspected.releaseTitle,
    detailsUrl: null,
    kind: GrabKind.parse(inspected.kind),
    title: inspected.title ?? '',
    year: inspected.year,
    season: inspected.season,
    episodes: inspected.episodes,
  };
}

/** A pasted link, which says nothing about what it holds. */
export function sourceFromLink(link: string, protocol: string): ReleaseSource {
  return {
    magnet: link.trim(),
    protocol,
    releaseTitle: '',
    detailsUrl: null,
    kind: 'movie',
    title: '',
    year: null,
    season: null,
    episodes: null,
  };
}
