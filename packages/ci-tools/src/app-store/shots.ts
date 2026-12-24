import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { oneByOne } from '../one-by-one';
import type { AscEditor } from '../testflight/asc-client';
import type { Shot } from './listing';

const POLLS = 30;
const POLL_MS = 4000;

const ShotSet = z.object({
  id: z.string(),
  attributes: z.object({ screenshotDisplayType: z.string() }),
});

const Operation = z.object({
  method: z.string(),
  url: z.url(),
  length: z.number(),
  offset: z.number(),
  requestHeaders: z.array(z.object({ name: z.string(), value: z.string() })),
});

const Reservation = z.object({
  data: z.object({
    id: z.string(),
    attributes: z.object({ uploadOperations: z.array(Operation) }),
  }),
});

const Existing = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      attributes: z.object({
        fileName: z.string(),
        sourceFileChecksum: z.string().nullish(),
        assetDeliveryState: z.object({ state: z.string() }).nullish(),
      }),
    }),
  ),
});

type Existing = z.infer<typeof Existing>['data'];

/** Sends one part of a picture where Apple said to. It stands in for the network in tests. */
export type Upload = (url: string, init: RequestInit) => Promise<Response>;

const listed = (asc: AscEditor, set: string) =>
  asc.get(`appScreenshotSets/${set}/appScreenshots?limit=50`, Existing);

const same = (there: Existing, wanted: readonly Shot[]) =>
  there.length === wanted.length &&
  there.every((s, i) => s.attributes.sourceFileChecksum === wanted[i]?.md5);

async function sendParts(
  shot: Shot,
  parts: z.infer<typeof Operation>[],
  upload: Upload,
): Promise<void> {
  await oneByOne(parts, async (part) => {
    const res = await upload(part.url, {
      method: part.method,
      headers: part.requestHeaders.map((h): [string, string] => [h.name, h.value]),
      body: new Uint8Array(shot.bytes.subarray(part.offset, part.offset + part.length)),
    });
    if (!res.ok) {
      throw new Error(`Apple refused a part of ${shot.name}: ${res.status}`);
    }
  });
}

async function addShot(
  asc: AscEditor,
  set: string,
  sent: { shot: Shot; upload: Upload },
): Promise<void> {
  const { shot, upload } = sent;
  const type = 'appScreenshots';
  const reserved = await asc.create(
    type,
    {
      data: {
        type,
        attributes: { fileName: shot.name, fileSize: shot.bytes.length },
        relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: set } } },
      },
    },
    Reservation,
  );
  const { id, attributes } = reserved.data;
  await sendParts(shot, attributes.uploadOperations, upload);
  await asc.patch(`${type}/${id}`, {
    data: { type, id, attributes: { uploaded: true, sourceFileChecksum: shot.md5 } },
  });
}

async function settle(asc: AscEditor, set: string, polls = POLLS): Promise<void> {
  const { data } = await listed(asc, set);
  const inState = (state: string) =>
    data.filter((s) => s.attributes.assetDeliveryState?.state === state);
  const failed = inState('FAILED').map((s) => s.attributes.fileName);
  if (failed.length > 0) {
    throw new Error(`Apple could not read ${failed.join(', ')}`);
  }
  if (polls > 0 && inState('COMPLETE').length < data.length) {
    await delay(POLL_MS);
    await settle(asc, set, polls - 1);
  }
}

async function makeSet(asc: AscEditor, page: string, display: string): Promise<string> {
  const type = 'appScreenshotSets';
  const body = {
    data: {
      type,
      attributes: { screenshotDisplayType: display },
      relationships: {
        appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: page } },
      },
    },
  };
  return (await asc.create(type, body, z.object({ data: ShotSet }))).data.id;
}

/** How many pictures one display received, 0 when the store already had them. */
async function fill(
  asc: AscEditor,
  set: string,
  sent: { shots: readonly Shot[]; upload: Upload },
): Promise<number> {
  const { data: there } = await listed(asc, set);
  if (same(there, sent.shots)) {
    return 0;
  }
  await oneByOne(there, (old) => asc.remove(`appScreenshots/${old.id}`));
  await oneByOne(sent.shots, (shot) => addShot(asc, set, { shot, upload: sent.upload }));
  await settle(asc, set);
  return sent.shots.length;
}

/**
 * Makes the pictures of one language's page those of `wanted`, by display, in
 * order. A display `wanted` does not name loses its pictures, so the store
 * scales the larger ones down for it. Gives how many pictures were sent.
 */
export async function putShots(
  asc: AscEditor,
  page: string,
  sent: { wanted: ReadonlyMap<string, readonly Shot[]>; upload?: Upload },
): Promise<number> {
  const { data: sets } = await asc.get(
    `appStoreVersionLocalizations/${page}/appScreenshotSets?limit=50`,
    z.object({ data: z.array(ShotSet) }),
  );
  const unwanted = sets.filter((s) => !sent.wanted.has(s.attributes.screenshotDisplayType));
  await oneByOne(unwanted, (set) => asc.remove(`appScreenshotSets/${set.id}`));
  const counts = await oneByOne([...sent.wanted], async ([display, shots]) => {
    const found = sets.find((s) => s.attributes.screenshotDisplayType === display);
    const set = found?.id ?? (await makeSet(asc, page, display));
    return fill(asc, set, { shots, upload: sent.upload ?? fetch });
  });
  return counts.reduce((sum, n) => sum + n, 0);
}
