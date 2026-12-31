import type { KromaClient } from '@kromatv/client';
import { isLanBase } from '@kromatv/core';
import * as FileSystem from 'expo-file-system/legacy';
import { z } from 'zod';
import type { SettledDownload } from '../prepared';

const LANES = 4;
const STRIPE = 4 * 1024 * 1024;
const WORTH_CUTTING = 64 * 1024 * 1024;
const ROOM_TO_JOIN = 2.2;

/** How a download is cut over several connections: each of the `lanes` carries
 * a block of `stripe` bytes in turn. */
export const Cut = z.object({
  lanes: z.number().int().positive(),
  stripe: z.number().int().positive(),
});
export type Cut = z.infer<typeof Cut>;

/** How many bytes the lane carries of a file of `total`. */
export function laneBytes({ lanes, stripe }: Cut, lane: number, total: number): number {
  const turn = lanes * stripe;
  const ofTheLast = Math.max(0, (total % turn) - lane * stripe);
  return Math.floor(total / turn) * stripe + Math.min(stripe, ofTheLast);
}

function cutOf({ status, follow }: SettledDownload, bytes: number): Cut | null {
  if (status === 'ready') {
    return { lanes: LANES, stripe: Math.ceil(bytes / LANES) };
  }
  return follow ? { lanes: LANES, stripe: STRIPE } : null;
}

async function hasRoomToJoin(bytes: number): Promise<boolean> {
  const free = await FileSystem.getFreeDiskStorageAsync().catch(() => 0);
  return free > bytes * ROOM_TO_JOIN;
}

/** How a file of about `bytes` is cut to arrive sooner. Null on the server's own
 * network, where one connection fills the line, for a small file, for one the
 * server cannot cut, and on a phone without the room to put the lanes together. */
export async function cutFor(
  client: KromaClient,
  settled: SettledDownload,
  bytes: number | null,
): Promise<Cut | null> {
  if (!bytes || bytes < WORTH_CUTTING || isLanBase(client.route.media())) {
    return null;
  }
  const cut = cutOf(settled, bytes);
  return cut && (await hasRoomToJoin(bytes)) ? cut : null;
}
