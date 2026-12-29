import { saveSession } from '@kromatv/client/accounts';
import { vi } from 'vitest';
import { memoryCaches } from '#web/shared/lib/device/cache-storage.fixture';
import { viewer } from '#web/shared/lib/providers/viewer-ids.fixture';

/** The style sheet of the build in use. */
export const SHEET = '/assets/kroma-1.css';

function half(name: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(name);
  if (!found) {
    throw new Error(`the page has no ${name}`);
  }
  return found;
}

/** A page as the build writes it, before the app has drawn anything, open for
 *  `reader`. Answers the store of the browser and the two halves of the page. */
export function builtPage(reader = 'ada') {
  const store = memoryCaches();
  vi.stubGlobal('caches', store);
  saveSession({ accessToken: 'access-1', user: viewer(reader) });
  document.body.innerHTML =
    `<link rel="stylesheet" href="${SHEET}">` +
    '<div data-kroma-theme="dark"><div class="kroma-routes"></div>' +
    '<div class="kroma-boot"><img alt=""></div></div>';
  return { store, routes: half('.kroma-routes'), boot: half('.kroma-boot') };
}
