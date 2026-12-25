// React Native has no synchronous storage.

import type { SubtitleAppearance } from '@kromatv/ui';
import { DEFAULT_SUB_APPEARANCE, migrateAppearance } from '@kromatv/ui';
import { useEffect, useState } from 'react';
import { loadPref, savePref } from '#mobile/lib/storage';

const KEY = 'subtitleStyle';

export function useSubAppearance(): [
  SubtitleAppearance,
  (next: Partial<SubtitleAppearance>) => void,
] {
  const [style, setStyle] = useState<SubtitleAppearance>(DEFAULT_SUB_APPEARANCE);

  useEffect(() => {
    let cancelled = false;
    loadPref(KEY)
      .then((raw) => {
        if (cancelled || !raw) {
          return;
        }
        try {
          // A style from before CEA-708 names a `box` or `outline` edge, and the cue would throw
          // on it.
          setStyle(migrateAppearance(JSON.parse(raw)));
        } catch {
          // A corrupt pref falls back to the defaults it was seeded from.
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const update = (next: Partial<SubtitleAppearance>) => {
    setStyle((prev) => {
      const merged = { ...prev, ...next };
      void savePref(KEY, JSON.stringify(merged));
      return merged;
    });
  };

  return [style, update];
}
