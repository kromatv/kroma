import { apiErrorText } from '@kromatv/client';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import type { RematchSubject } from '#web/features/catalog/rematch/use-candidates.hook';
import { useAuth } from '#web/shared/lib/providers/auth';

/** The TMDB id being applied, `reset` while the pin is being cleared. */
export type Applying = number | 'reset' | null;

/** The match being given to a title, and why the server refused one. Applying
 * `null` hands the title back to the automatic match. */
export interface Match {
  applying: Applying;
  refusal: string | null;
  apply: (tmdbId: number | null) => void;
}

/** Gives a title the match picked for it. `onApplied` runs once the server has
 * queued the correction, not once the new artwork is there. */
export function useMatch({ kind, subjectId }: RematchSubject, onApplied: () => void): Match {
  const t = useT();
  const { client } = useAuth();
  const [applying, setApplying] = useState<Applying>(null);
  const [refusal, setRefusal] = useState<string | null>(null);

  const apply = (tmdbId: number | null) => {
    setApplying(tmdbId ?? 'reset');
    setRefusal(null);
    client.media.rematch
      .set(kind, subjectId, tmdbId)
      .then(onApplied)
      .catch((error: unknown) => setRefusal(apiErrorText(error, t('rematch.applyFailed'))))
      .finally(() => setApplying(null));
  };

  return { applying, refusal, apply };
}
