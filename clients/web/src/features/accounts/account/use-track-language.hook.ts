import { prefValue } from '@kromatv/core/react';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import {
  saveTrackLanguage,
  type TrackLanguage,
} from '#web/features/accounts/account/track-language';
import type { useSave } from '#web/features/accounts/account/ui';
import { useAuth } from '#web/shared/lib/providers/auth';

/** The account's language for `track` as a picker shows it, and `choose`, which
 *  saves another through `save` and goes back to this one when it is refused. */
export function useTrackLanguage(track: TrackLanguage, save: ReturnType<typeof useSave>) {
  const t = useT();
  const auth = useAuth();
  const [value, setValue] = useState(() => prefValue(auth.user?.[track] ?? null));

  const choose = (next: string) => {
    const before = value;
    setValue(next);
    void save.run(async () => {
      try {
        setValue(await saveTrackLanguage(auth, track, next));
      } catch (error) {
        setValue(before);
        throw error;
      }
    }, t('account.saveFailed'));
  };

  return { value, choose };
}
