import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import type { AscEditor } from '../testflight/asc-client';
import { PLATFORMS } from './listing';
import type { StorePage } from './versions';

const POLL_MS = 30_000;
const REFUSED = new Set(['FAILED', 'INVALID']);

const Builds = z.object({
  data: z.array(
    z.object({ id: z.string(), attributes: z.object({ processingState: z.string() }) }),
  ),
});

const Submission = z.object({ id: z.string() });

const Items = z.object({
  data: z.array(
    z.object({
      relationships: z.object({
        appStoreVersion: z.object({ data: z.object({ id: z.string() }).nullish() }).optional(),
      }),
    }),
  ),
});

/** The build a release run made, by the numbers it stamped. */
export interface ReleasedBuild {
  version: string;
  build: string;
}

/** The id of `wanted` once Apple has processed it. Refuses one Apple turned down, or one that is not there by `deadline`. */
export async function processedBuild(
  asc: AscEditor,
  page: StorePage,
  { wanted, deadline }: { wanted: ReleasedBuild; deadline: number },
): Promise<string> {
  const query = new URLSearchParams({
    'filter[app]': page.app,
    'filter[preReleaseVersion.platform]': PLATFORMS[page.platform],
    'filter[preReleaseVersion.version]': wanted.version,
    'filter[version]': wanted.build,
    limit: '1',
  });
  const [build] = (await asc.get(`builds?${query.toString()}`, Builds)).data;
  const state = build?.attributes.processingState ?? 'not there';
  if (build && state === 'VALID') {
    return build.id;
  }
  if (REFUSED.has(state) || Date.now() >= deadline) {
    throw new Error(`build ${wanted.build} of ${wanted.version} (${page.platform}) is ${state}`);
  }
  await delay(POLL_MS);
  return processedBuild(asc, page, { wanted, deadline });
}

/** Makes `build` the one Apple reviews and ships as `version`. */
export async function attachBuild(asc: AscEditor, version: string, build: string): Promise<void> {
  await asc.patch(`appStoreVersions/${version}/relationships/build`, {
    data: { type: 'builds', id: build },
  });
}

async function draft(asc: AscEditor, page: StorePage): Promise<string> {
  const platform = PLATFORMS[page.platform];
  const query = `filter[app]=${page.app}&filter[platform]=${platform}&filter[state]=READY_FOR_REVIEW`;
  const { data } = await asc.get(
    `reviewSubmissions?${query}&limit=1`,
    z.object({ data: z.array(Submission) }),
  );
  if (data[0]) {
    return data[0].id;
  }
  const body = {
    data: {
      type: 'reviewSubmissions',
      attributes: { platform },
      relationships: { app: { data: { type: 'apps', id: page.app } } },
    },
  };
  return (await asc.create('reviewSubmissions', body, z.object({ data: Submission }))).data.id;
}

async function addVersion(asc: AscEditor, submission: string, version: string): Promise<void> {
  const path = `reviewSubmissions/${submission}/items?include=appStoreVersion&limit=50`;
  const { data } = await asc.get(path, Items);
  if (data.some((item) => item.relationships.appStoreVersion?.data?.id === version)) {
    return;
  }
  await asc.post('reviewSubmissionItems', {
    data: {
      type: 'reviewSubmissionItems',
      relationships: {
        reviewSubmission: { data: { type: 'reviewSubmissions', id: submission } },
        appStoreVersion: { data: { type: 'appStoreVersions', id: version } },
      },
    },
  });
}

/** Sends `version` to App Review, in the submission `page` has waiting or in a new one. */
export async function sendForReview(
  asc: AscEditor,
  page: StorePage,
  version: string,
): Promise<void> {
  const id = await draft(asc, page);
  await addVersion(asc, id, version);
  await asc.patch(`reviewSubmissions/${id}`, {
    data: { type: 'reviewSubmissions', id, attributes: { submitted: true } },
  });
}
