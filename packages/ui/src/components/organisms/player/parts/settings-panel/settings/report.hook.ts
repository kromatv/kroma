import { useRef, useState } from 'react';
import type { PlayerReportCategory } from '#ui/components/organisms/player/media-types';

type ReportState = 'idle' | 'busy' | 'done' | 'failed';

/** Sends one report at a time, and none after the first that got through. */
export function useReport(onReport: (category: PlayerReportCategory) => Promise<void>) {
  const [state, setState] = useState<ReportState>('idle');

  // A ref: a press reads it when it happens, where `state` is from the last render and would drop
  // a quick retry.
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
