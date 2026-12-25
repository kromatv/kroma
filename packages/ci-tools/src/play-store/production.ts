import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { ApiError } from '../json-call';
import { oneByOne } from '../one-by-one';
import type { StoreNote } from '../release/store-notes';
import type { Play } from './play-client';

/** The two public tracks of the app, by the screen each one serves. */
export const PRODUCTION = { phone: 'production', tv: 'tv:production' } as const;

/** A bundle the release run built, and what the store says of it. */
export interface StoreBundle {
  track: string;
  versionCode: number;
  file: string;
  name: string;
  notes: StoreNote[];
}

const Edit = z.object({ id: z.string().nonempty() });
const Bundle = z.object({ versionCode: z.number() });
const Bundles = z.object({ bundles: z.array(Bundle).default([]) });

const Releases = z.object({
  releases: z.array(z.object({ releaseLifecycleState: z.string().optional() })).default([]),
});

const UNDER_REVIEW = new Set([
  'RELEASE_LIFECYCLE_STATE_IN_REVIEW',
  'RELEASE_LIFECYCLE_STATE_QUEUED',
]);

const alreadyThere = (error: unknown) =>
  error instanceof ApiError && error.status === 403 && /already been used/i.test(error.detail);

async function uploadBundle(play: Play, edit: string, bundle: StoreBundle): Promise<void> {
  const path = `edits/${edit}/bundles`;
  const { bundles } = await play.get(path, Bundles);
  if (bundles.some((b) => b.versionCode === bundle.versionCode)) {
    return;
  }
  try {
    const { versionCode } = await play.upload(path, readFileSync(bundle.file), Bundle);
    if (versionCode !== bundle.versionCode) {
      throw new Error(`${bundle.file} holds ${versionCode}, not ${bundle.versionCode}`);
    }
  } catch (error) {
    if (!alreadyThere(error)) {
      throw error;
    }
  }
}

async function putTrack(play: Play, edit: string, bundle: StoreBundle): Promise<void> {
  const rollout = {
    name: bundle.name,
    versionCodes: [String(bundle.versionCode)],
    status: 'completed',
    releaseNotes: bundle.notes.map((n) => ({ language: n.locale, text: n.text })),
  };
  await play.put(`edits/${edit}/tracks/${encodeURIComponent(bundle.track)}`, {
    track: bundle.track,
    releases: [rollout],
  });
}

/**
 * Gives every bundle to everyone on its track, in one edit, so the phone and
 * the television go to review together. A bundle a testing track already
 * brought to Google Play is not sent twice.
 */
export async function release(play: Play, bundles: readonly StoreBundle[]): Promise<void> {
  const { id } = await play.post('edits', Edit);
  await oneByOne(bundles, async (bundle) => {
    await uploadBundle(play, id, bundle);
    await putTrack(play, id, bundle);
  });
  await play.post(`edits/${id}:commit`, Edit);
}

/** Whether Google still reviews a release of `track`. */
export async function underReview(play: Play, track: string): Promise<boolean> {
  const { releases } = await play.get(`tracks/${encodeURIComponent(track)}/releases`, Releases);
  return releases.some((r) => UNDER_REVIEW.has(r.releaseLifecycleState ?? ''));
}
