import * as FileSystem from 'expo-file-system/legacy';
import { type CutMeta, laneFiles, plansLeft } from './lane-files';
import { type LaneTask, LaneTasks, laneId } from './lane-tasks';

/** A download in lanes that goes on after a launch, and the ids of its lanes. */
export interface LanesLeft {
  meta: CutMeta;
  task: LaneTasks;
  ids: string[];
}

const GOES_ON: ReadonlySet<LaneTask['state']> = new Set(['DOWNLOADING', 'PAUSED']);

async function sizeOf(uri: string): Promise<number> {
  const info = await FileSystem.getInfoAsync(uri).catch(() => null);
  return info?.exists ? info.size : 0;
}

async function whatIsLeft(meta: CutMeta, tasks: readonly LaneTask[]): Promise<LanesLeft | null> {
  const ids = laneFiles(meta).map((_, lane) => laneId(meta.item.id, lane));
  const sizes = await Promise.all(laneFiles(meta).map(sizeOf));
  const missing = ids.filter((_, lane) => !sizes[lane]);
  const live = tasks.filter(({ id, state }) => missing.includes(id) && GOES_ON.has(state));
  if (live.length < missing.length) {
    return null;
  }
  const arrived = sizes.reduce((sum, size) => sum + size, 0);
  return { meta, ids, task: new LaneTasks(meta.item.id, live, arrived) };
}

/** The downloads in lanes an earlier launch began, of which every lane is on the
 * phone or among the `tasks` the platform still holds. One that misses a lane is
 * left out: what the server sends now can be another file. */
export async function lanesLeft(tasks: readonly LaneTask[]): Promise<LanesLeft[]> {
  const plans = await plansLeft();
  const left = await Promise.all(plans.map((meta) => whatIsLeft(meta, tasks)));
  return left.filter((found) => found !== null);
}
