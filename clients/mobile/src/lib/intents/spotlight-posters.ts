import { requireOptionalNativeModule } from 'expo';
import { z } from 'zod';

interface NativePosters {
  keepPosters: (posters: Record<string, string>) => Promise<unknown>;
}

const native = requireOptionalNativeModule<NativePosters>('AppIntentsSetup');

const Added = z.number().int().nonnegative();

/** Downloads the posters of `posters` (file name to URL) the device does not
 *  keep yet and drops the ones it no longer lists. Resolves how many it added:
 *  none where the app has no Spotlight (Android, the web). */
export async function keepPosters(posters: Record<string, string>): Promise<number> {
  if (!native) {
    return 0;
  }
  const added = Added.safeParse(await native.keepPosters(posters));
  return added.success ? added.data : 0;
}
