import { useRef, useState } from 'react';
import type { PlayerReportCategory } from '#ui/components/organisms/player/media-types';

type ReportState = 'idle' | 'busy' | 'done' | 'failed';

/** Sends one report at a time, and none after the first that got through. */
export function useReport(onReport: (category: PlayerReportCategory) => Promise<void>) {
  const [state, setState] = useState<ReportState>('idle');

  // In-flight is a ref, not `state`: a press reads it at press time, whereas
  // `state` is whatever the last committed render closed over. After a failure
  // that difference drops the viewer's retry if they press before React has
  // re-rendered.
  const sending = useRef(false);

  const send = (category: PlayerReportCategory) => {
    if (sending.current || state === 'done') {
      return;
    }
    sending.current = true;
    setState('busy');
    onReport(category)
      .then(() => setState('done'))
      .catch(() => setState('failed'))
      .finally(() => {
        sending.current = false;
      });
  };

  return { state, send };
}
