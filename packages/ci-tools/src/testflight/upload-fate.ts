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

const Builds = z.object({
  data: z.array(
    z.object({ attributes: z.object({ version: z.string(), processingState: z.string() }) }),
  ),
});

type Reader = Pick<Asc, 'get'>;

interface Held {
  build: string;
  state: string;
  reasons: string;
}

/** What App Store Connect holds of the newest upload of one platform. */
export interface UploadFate {
  platform: Platform;
  upload: string;
  build: string;
  /** Why Apple refused it, null when it did not. */
  refusal: string | null;
}

const NEWEST = { sort: '-uploadedDate', limit: '1' };

const path = (resource: string, params: Record<string, string>) =>
  `${resource}?${new URLSearchParams({ ...params, ...NEWEST }).toString()}`;

const spelled = ({ code, description }: z.infer<typeof Reason>) =>
  [code, description].filter(Boolean).join(': ');

async function newestUpload(asc: Reader, app: string, platform: Platform): Promise<Held | null> {
  const wanted = path(`apps/${app}/buildUploads`, { 'filter[platform]': platform });
  const newest = (await asc.get(wanted, Uploads)).data[0]?.attributes;
  return newest
    ? {
        build: newest.cfBundleVersion,
        state: newest.state.state,
        reasons: (newest.state.errors ?? []).map(spelled).join('; '),
      }
    : null;
}

async function newestOfAnyState(asc: Reader, app: string, platform: Platform) {
  const wanted = path('builds', {
    'filter[app]': app,
    'filter[preReleaseVersion.platform]': platform,
  });
  const newest = (await asc.get(wanted, Builds)).data[0]?.attributes;
  return newest ? { build: newest.version, state: newest.processingState, reasons: '' } : null;
}

const REFUSED = new Set(['FAILED', 'INVALID']);

const named = (held: Held | null) => (held ? `${held.build} ${held.state}` : 'none');

/** Reads what became of the newest upload of `platform`. Apple can refuse one it had accepted, and
 *  says so by mail alone. */
export async function uploadFate(
  asc: Reader,
  app: string,
  platform: Platform,
): Promise<UploadFate> {
  const upload = await newestUpload(asc, app, platform);
  const build = await newestOfAnyState(asc, app, platform);
  const refused = [upload, build].find((held) => held && REFUSED.has(held.state));
  return {
    platform,
    upload: named(upload),
    build: named(build),
    refusal: refused
      ? `Apple refused ${platform} build ${refused.build}: ${refused.reasons || 'no reason given'}`
      : null,
  };
}
