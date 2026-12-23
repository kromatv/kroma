import { onTizenLink, readTizenLink } from '#tv/shared/preview/tizen-link';
import { tizen } from '#tv/shared/preview/tizen';
import type { DeepLink } from '#tv/shared/preview/types';

/** Owns links delivered before this catalogue mounts. */
export function createDeepLinks() {
  // A link pushed before anyone is listening is kept and read once the catalogue
  // mounts (a launcher tile cold-starts the app); with a listener it is delivered
  // and not kept, or a remount would replay an old tile.
  let pending: DeepLink | null = null;
  const listeners = new Set<(link: DeepLink) => void>();

  /** Open `link` from outside React; called by a shell. */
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

  /** The tile selection that launched/targeted the app, or null. */
  function readDeepLink(): DeepLink | null {
    const platform = tizen();
    return platform ? readTizenLink(platform) : takePendingDeepLink();
  }

  /** Fire `cb` when the running app is re-targeted by a preview tile; the cold
   *  launch is covered by readDeepLink(). Returns a cleanup function. */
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
