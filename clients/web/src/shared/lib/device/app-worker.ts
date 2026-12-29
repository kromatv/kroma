import { forgetForNewest } from '#web/shared/lib/device/app-shell';
import { type Builds, startNewestWhenAway } from '#web/shared/lib/device/newest-when-away';
import { keepRouterFromReloading, noteBuild } from '#web/shared/lib/device/start-again';
import { stampName } from '#web/shared/lib/device/version-stamp';

/** The worker behind this page: the app's document kept for the next visits,
 *  and Web Push. Registered once, whoever asks first. */
export async function registerWorker(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  return existing ?? navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

async function pageLoaded(): Promise<void> {
  if (document.readyState !== 'complete') {
    await new Promise((resolve) => globalThis.addEventListener('load', resolve, { once: true }));
  }
}

/** Starts the app again from the server's current build, not from the one this
 *  browser keeps. */
export async function startNewest(): Promise<void> {
  await forgetForNewest().catch(() => undefined);
  location.reload();
}

/** Has this page start from this browser on its next visit, and move to a newer
 *  build of the server without an error: at once for a part that is gone, else
 *  while nobody looks at the tab. */
export function keepAppHere(builds: Builds): void {
  noteBuild(stampName(builds.runs));
  globalThis.addEventListener('vite:preloadError', keepRouterFromReloading);
  startNewestWhenAway(builds);
  if ('serviceWorker' in navigator && globalThis.isSecureContext) {
    void pageLoaded()
      .then(registerWorker)
      .catch(() => undefined);
  }
}
