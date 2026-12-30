import { tauriInvoke } from './tauri-invoke';

const EVERY_MS = 10_000;

/**
 * Leaves a copy of what the page stores beside the app's data, and renews it when it changes: the
 * native app that takes this one's place starts from it, so nobody signs in again.
 */
export function keepStore(): void {
  const invoke = tauriInvoke();
  if (!invoke) {
    return;
  }
  let kept = '';
  const copy = () => {
    const entries = JSON.stringify(localStorage);
    if (entries === kept) {
      return;
    }
    kept = entries;
    invoke('keep_store', { entries }).catch(() => undefined);
  };
  copy();
  setInterval(copy, EVERY_MS);
  addEventListener('pagehide', copy);
}
