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

const spelled = ({ code, description }: z.infer<typeof Reason>) =>
  [code, description].filter(Boolean).join(': ');

/** Why Apple refused the newest upload of `platform`, or null when it did not. Apple says it by mail
 *  alone, after the upload has succeeded. */
export async function refusedUpload(
  asc: Pick<Asc, 'get'>,
  app: string,
  platform: Platform,
): Promise<string | null> {
  const query = new URLSearchParams({
    'filter[platform]': platform,
    sort: '-uploadedDate',
    limit: '1',
  });
  const { data } = await asc.get(`apps/${app}/buildUploads?${query.toString()}`, Uploads);
  const newest = data[0]?.attributes;
  if (newest?.state.state !== 'FAILED') {
    return null;
  }
  const reasons = (newest.state.errors ?? []).map(spelled).join('; ');
  return `Apple refused ${platform} build ${newest.cfBundleVersion}: ${reasons || 'no reason given'}`;
}
