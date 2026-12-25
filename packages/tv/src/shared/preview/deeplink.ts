import { onTizenLink, readTizenLink } from '#tv/shared/preview/tizen-link';
import { tizen } from '#tv/shared/preview/tizen';
import type { DeepLink } from '#tv/shared/preview/types';

/** Owns links delivered before this catalogue mounts. */
export function createDeepLinks() {
  // A link pushed before anyone listens waits here. One that was heard does not, or a remount
  // would replay it.
  let pending: DeepLink | null = null;
  const listeners = new Set<(link: DeepLink) => void>();

  function requestDeepLink(link: DeepLink): void {
    if (listeners.size === 0) {
      pending = link;
      return;
    }
    for (const listener of listeners) {
      listener(link);
    }
  }

  function takePendingDeepLink(): DeepLink | null {
    const link = pending;
    pending = null;
    return link;
  }

  function readDeepLink(): DeepLink | null {
    const platform = tizen();
    return platform ? readTizenLink(platform) : takePendingDeepLink();
  }

  /** The link of a cold launch comes through readDeepLink(). */
  function onDeepLink(cb: (link: DeepLink) => void): () => void {
    listeners.add(cb);
    const link = takePendingDeepLink();
    if (link) {
      cb(link);
    }
    const stopTizen = onTizenLink(cb);
    return () => {
      listeners.delete(cb);
      stopTizen();
    };
  }

  return { requestDeepLink, readDeepLink, onDeepLink };
}
export type DeepLinks = ReturnType<typeof createDeepLinks>;
