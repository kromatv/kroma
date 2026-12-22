import type { JudgedFile } from './judgement-schemas';
import type { QualityGoal } from './quality-target';
import { unitTag } from './unit-tag';

export type FileVerdict = 'reached' | 'below' | 'kept';

export function verdictOf(file: JudgedFile, goal: QualityGoal | null): FileVerdict {
  if (goal?.kind === 'keep') {
    return 'kept';
  }
  return file.belowTarget ? 'below' : 'reached';
}

/** The last segment of its path, or its id while the library holds no path. */
export function fileName({ relPath, fileId }: JudgedFile): string {
  const path = relPath ?? fileId;
  return path.split('/').pop() || path;
}

/** The season or the episodes a file holds, null for a film. */
export function fileUnit({ season, episode, episodeEnd }: JudgedFile): string | null {
  return season == null ? null : unitTag(season, episode, episodeEnd);
}
