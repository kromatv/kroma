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

/** An upload Apple received. */
export interface SentUpload {
  build: string;
  state: string;
  /** Why Apple refused it, null when it did not. */
  refusal: string | null;
}

interface Wanted {
  app: string;
  platform: Platform;
  /** Every version without one. */
  version?: string;
}

/** The uploads Apple received, the highest build number first. One that was begun and never sent is
 *  left out, and since it has no date they are sorted by number. */
export async function sentUploads(
  asc: Pick<Asc, 'get'>,
  { app, platform, version }: Wanted,
): Promise<SentUpload[]> {
  const query = new URLSearchParams({
    'filter[platform]': platform,
    ...(version === undefined ? {} : { 'filter[cfBundleShortVersionString]': version }),
    'filter[state]': 'PROCESSING,FAILED,COMPLETE',
    sort: '-cfBundleVersion',
    limit: '200',
  });
  const { data } = await asc.get(`apps/${app}/buildUploads?${query.toString()}`, Uploads);
  return data.map(({ attributes: { cfBundleVersion: build, state } }) => {
    const reasons = state.errors?.map(spelled).join('; ') || 'no reason given';
    const refusal = `Apple refused ${platform} build ${build}: ${reasons}`;
    return { build, state: state.state, refusal: state.state === 'FAILED' ? refusal : null };
  });
}

/** Reads what became of the newest upload of `platform`. Apple can refuse one it had accepted, and
 *  says so by mail alone. */
export async function uploadFate(
  asc: Pick<Asc, 'get'>,
  app: string,
  platform: Platform,
): Promise<UploadFate> {
  const [newest] = await sentUploads(asc, { app, platform });
  if (!newest) {
    return { platform, upload: 'none', refusal: null };
  }
  return { platform, upload: `${newest.build} ${newest.state}`, refusal: newest.refusal };
}
