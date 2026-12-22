import { useCallback, useState } from 'react';
import { useLater } from '#web/shared/lib/use-later.hook';

const COPIED_MS = 1500;

/** Copies a text, and says it did for a moment. A browser that refuses, or a
 * page with no clipboard, leaves `copied` as it was. */
export function useCopied() {
  const [copied, setCopied] = useState(false);
  const later = useLater();
  const copy = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        return;
      }
      setCopied(true);
      later(() => setCopied(false), COPIED_MS);
    },
    [later],
  );
  return { copied, copy };
}
