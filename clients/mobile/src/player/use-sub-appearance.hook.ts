// React Native has no synchronous storage.

import type { SubtitleAppearance } from '@kromatv/ui';
import { DEFAULT_SUB_APPEARANCE, migrateAppearance } from '@kromatv/ui';
import { useEffect, useState } from 'react';
import { loadPref, savePref } from '#mobile/lib/storage';
import { whenAnswered } from '@kromatv/core/react';

const KEY = 'subtitleStyle';

export function useSubAppearance(): [
  SubtitleAppearance,
  (next: Partial<SubtitleAppearance>) => void,
] {
  const [style, setStyle] = useState<SubtitleAppearance>(DEFAULT_SUB_APPEARANCE);

  useEffect(
    () =>
      // A style from before CEA-708 names a `box` or `outline` edge, and the cue would throw on it.
      whenAnswered(loadPref(KEY), (raw) => raw && setStyle(migrateAppearance(JSON.parse(raw)))),
    [],
  );

  const update = (next: Partial<SubtitleAppearance>) => {
    setStyle((prev) => {
      const merged = { ...prev, ...next };
      void savePref(KEY, JSON.stringify(merged));
      return merged;
    });
  };

  return [style, update];
}
