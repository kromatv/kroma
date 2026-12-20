import { requireOptionalNativeModule } from 'expo';

interface NativeSetup {
  keepPosters: (posters: Record<string, string>) => Promise<unknown>;
  showTitles: () => Promise<unknown>;
}

const native = requireOptionalNativeModule<NativeSetup>('AppIntentsSetup');

/** Downloads the posters of `posters` (file name to URL) the device does not
 *  keep yet and drops the ones it no longer lists. Does nothing where the app
 *  has no Spotlight (Android, the web). */
export async function keepPosters(posters: Record<string, string>): Promise<void> {
  await native?.keepPosters(posters);
}

/** Puts the published title catalog in Spotlight, each title under its catalog
 *  id with its poster and summary, unless Spotlight already holds it. Does
 *  nothing where the app has no Spotlight. */
export async function showTitles(): Promise<void> {
  await native?.showTitles();
}
