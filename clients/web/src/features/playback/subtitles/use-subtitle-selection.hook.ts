import { LANG_OFF, preferredSubIndex } from '@kromatv/core';
import { useCallback, useState } from 'react';
import type { SubtitleView } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useLangPrefs } from '#web/shared/lib/settings/lang-pref.hook';

export interface SubtitleSelection {
  activeIndex: number | null;
  /** Moves the selection without touching the account's preference. */
  select: React.Dispatch<React.SetStateAction<number | null>>;
  /** The viewer's own pick, remembered as their language. Off is remembered too;
   * a track that declares no language leaves the preference alone. */
  pick: (index: number | null) => void;
}

function preferredTrack(
  embedded: readonly SubtitleView[],
  language: string | null | undefined,
): number | null {
  return preferredSubIndex(
    embedded.map((track) => ({ ...track, generated: track.downloaded })),
    language,
  );
}

/** Which subtitle is on: the account's preferred language among the `embedded`
 * tracks, applied once the account is known, then what the viewer picks. */
export function useSubtitleSelection(
  embedded: readonly SubtitleView[],
  tracks: readonly SubtitleView[],
): SubtitleSelection {
  const { user } = useAuth();
  const { setSubtitle } = useLangPrefs();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const [prefApplied, setPrefApplied] = useState(false);
  if (!prefApplied && user) {
    setPrefApplied(true);
    const preferred = preferredTrack(embedded, user.subtitleLanguage);
    if (preferred !== null) {
      setActiveIndex(preferred);
    }
  }

  const pick = useCallback(
    (index: number | null) => {
      setActiveIndex(index);
      const language =
        index === null ? LANG_OFF : tracks.find((track) => track.index === index)?.language;
      if (language) {
        setSubtitle(language);
      }
    },
    [setSubtitle, tracks],
  );

  return { activeIndex, select: setActiveIndex, pick };
}
