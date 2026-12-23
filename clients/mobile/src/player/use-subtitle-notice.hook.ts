import { useEffect, useRef, useState } from 'react';
import { useT } from '#mobile/lib/i18n';
import type { Subtitles } from './use-subtitles.hook';

const FAILURE_SHOWN_MS = 2500;

/** What to say over the video about the chosen subtitle: that it is being
 * prepared (the server may read the whole file first), or that it could not be
 * read. The sheet it was chosen in is closed by then. */
export function useSubtitleNotice({ failed, loading }: Subtitles): string | null {
  const t = useT();
  const [failure, setFailure] = useState<string | null>(null);
  const failedBefore = useRef(0);
  useEffect(() => {
    const isNew = failed.size > failedBefore.current;
    failedBefore.current = failed.size;
    if (!isNew) {
      return undefined;
    }
    setFailure(t('error.subtitleUnavailable'));
    const timer = setTimeout(() => setFailure(null), FAILURE_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [failed, t]);
  return loading ? t('player.subPreparing') : failure;
}
