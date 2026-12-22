import type { ManualAddBody } from '@kromatv/module-acquisition/schemas';
import { type GrabTarget, numberIn, numbersOf } from './grab-target';
import type { ReleaseSource } from './release-source';

/** What the server is asked to queue: `source` under the title in `target`,
 *  whole when `onlyFiles` is null. */
export function manualAddBody(
  source: ReleaseSource,
  target: GrabTarget,
  onlyFiles: number[] | null,
): ManualAddBody {
  return {
    magnetOrUrl: source.magnet,
    protocol: source.protocol,
    releaseTitle: source.releaseTitle || null,
    kind: target.kind,
    title: target.title.trim() || null,
    year: numberIn(target.year),
    ...numbersOf(target),
    tmdbId: target.tmdbId,
    onlyFiles,
    detailsUrl: source.detailsUrl,
  };
}
