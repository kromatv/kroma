import { z } from 'zod';
import type { Platform } from './app-inputs';
import type { Asc } from './asc-client';

const Reason = z.object({ code: z.string().optional(), description: z.string().optional() });

const Uploads = z.object({
  data: z.array(
    z.object({
      attributes: z.object({
        cfBundleVersion: z.string(),
        state: z.object({ state: z.string(), errors: z.array(Reason).nullish() }),
      }),
    }),
  ),
});

/** What App Store Connect holds of the newest upload of one platform. */
export interface UploadFate {
  platform: Platform;
  /** Its build number and state, `none` without one. */
  upload: string;
  /** Why Apple refused it, null when it did not. */
  refusal: string | null;
}

const spelled = ({ code, description }: z.infer<typeof Reason>) =>
  [code, description].filter(Boolean).join(': ');

/** Reads what became of the newest upload of `platform`. Apple can refuse one it had accepted, and
 *  says so by mail alone. An upload that was begun and never sent is left out, and since it has no
 *  date the newest is found by its number. */
export async function uploadFate(
  asc: Pick<Asc, 'get'>,
  app: string,
  platform: Platform,
): Promise<UploadFate> {
  const query = new URLSearchParams({
    'filter[platform]': platform,
    'filter[state]': 'PROCESSING,FAILED,COMPLETE',
    sort: '-cfBundleVersion',
    limit: '1',
  });
  const { data } = await asc.get(`apps/${app}/buildUploads?${query.toString()}`, Uploads);
  const newest = data[0]?.attributes;
  if (!newest) {
    return { platform, upload: 'none', refusal: null };
  }
  const { cfBundleVersion: build, state } = newest;
  const reasons = (state.errors ?? []).map(spelled).join('; ') || 'no reason given';
  const refusal = `Apple refused ${platform} build ${build}: ${reasons}`;
  return {
    platform,
    upload: `${build} ${state.state}`,
    refusal: state.state === 'FAILED' ? refusal : null,
  };
}
