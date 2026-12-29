import { forgetForNewest } from '#web/shared/lib/device/app-shell';

const RELOADED = 'kroma.reloaded-for-build';
const ONCE_MS = 60_000;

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

function isJustReloaded(): boolean {
  return Date.now() - Number(sessionStorage.getItem(RELOADED)) < ONCE_MS;
}

function reloadForBuild(event: Event): void {
  if (isJustReloaded()) {
    return;
  }
  event.preventDefault();
  sessionStorage.setItem(RELOADED, String(Date.now()));
  void startNewest();
}

/** Has this page start from this browser on its next visit, and start again now
 *  when a part of it is gone from the server because a newer build took its
 *  place. */
export function keepAppHere(): void {
  globalThis.addEventListener('vite:preloadError', reloadForBuild);
  if ('serviceWorker' in navigator && globalThis.isSecureContext) {
    void pageLoaded()
      .then(registerWorker)
      .catch(() => undefined);
  }
}
