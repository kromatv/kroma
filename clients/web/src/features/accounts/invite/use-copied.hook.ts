import { useCallback, useState } from 'react';
import { copyText } from '#web/shared/lib/device/copy-text';
import { useLater } from '#web/shared/lib/use-later.hook';

const COPIED_MS = 1500;

/** Copies a text, and says it did for a moment. A browser that refuses leaves
 * `copied` as it was. */
export function useCopied() {
  const [copied, setCopied] = useState(false);
  const later = useLater();
  const copy = useCallback(
    async (text: string) => {
      if (await copyText(text)) {
        setCopied(true);
        later(() => setCopied(false), COPIED_MS);
      }
    },
    [later],
  );
  return { copied, copy };
}
