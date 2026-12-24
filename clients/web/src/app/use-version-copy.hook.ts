import type { CopyState } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { copyText } from '#web/shared/lib/device/copy-text';

const CONFIRM_MS = 1200;

/** Copies a report, on http too, and says for a moment how that went. */
export function useVersionCopy(report: string) {
  const [state, setState] = useState<CopyState>('idle');

  useEffect(() => {
    if (state === 'idle') {
      return undefined;
    }
    const timer = setTimeout(() => setState('idle'), CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = () => {
    void copyText(report).then((copied) => setState(copied ? 'copied' : 'failed'));
  };

  return { state, copy };
}
