import { useCallback, useEffect, useMemo, useState } from 'react';
import { createDeepLinks, type DeepLinks } from '#tv/shared/preview';
import type { AppLink } from '#tv/shared/together/app-link';

/** The title the app was asked to open from outside: as it launched, while it
 * ran, or through `openLink`. */
export function useAppLink(supplied?: DeepLinks) {
  const [owned] = useState(createDeepLinks);
  const { readDeepLink, onDeepLink } = supplied ?? owned;
  const [deepLink, setDeepLink] = useState<AppLink | null>(() => readDeepLink());
  const clearDeepLink = useCallback(() => setDeepLink(null), []);

  useEffect(() => onDeepLink(setDeepLink), [onDeepLink]);

  const link = useMemo(() => ({ deepLink, clearDeepLink }), [deepLink, clearDeepLink]);
  return { link, openLink: setDeepLink };
}
