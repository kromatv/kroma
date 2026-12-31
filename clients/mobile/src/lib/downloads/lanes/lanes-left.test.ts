import { mediaItem } from '@kromatv/client/test';
import { beforeEach, expect, it } from 'vitest';
import { fakeTask } from '../drive-task.fixture';
import type { LaneTask } from './lane-tasks';
import { disk, filmOf } from './phone-disk.fixture';

const { keepPlan, laneFiles } = await import('./lane-files');
const { lanesLeft } = await import('./lanes-left');
const { DIR } = await import('../paths');

const meta = {
  item: mediaItem('i1', { title: 'Heat' }),
  fileUri: `${DIR}i1.mp4`,
  raw: false,
  estimatedTotal: null,
  cut: { lanes: 2, stripe: 100 },
};
const downloadTask = (id: string, state: LaneTask['state'], bytesDownloaded: number): LaneTask => ({
  ...fakeTask(state).task,
  id,
  bytesDownloaded,
});

const [first = '', second = ''] = laneFiles(meta);

beforeEach(async () => {
  disk.files.clear();
  await keepPlan(meta);
});

it('goes on with the lanes on the phone and those the platform still carries', async () => {
  disk.files.set(first, filmOf(300));
  const tasks = [downloadTask('i1~1', 'DOWNLOADING', 40), downloadTask('i2', 'DOWNLOADING', 7)];

  const left = await lanesLeft(tasks);

  expect(left.map(({ meta: { item }, ids }) => [item.id, ids])).toEqual([['i1', ['i1~0', 'i1~1']]]);
  expect(left[0]?.task).toMatchObject({ id: 'i1', state: 'DOWNLOADING', bytesDownloaded: 340 });
});

it('is done once every lane is on the phone, with no task left', async () => {
  disk.files.set(first, filmOf(300));
  disk.files.set(second, filmOf(250));

  const left = await lanesLeft([]);

  expect(left[0]?.task).toMatchObject({ state: 'DONE', bytesDownloaded: 550 });
});

it.each([
  ['nobody has', []],
  ['the platform gave up', [downloadTask('i1~1', 'FAILED', 40)]],
])('leaves out a download with a lane %s', async (_, tasks) => {
  disk.files.set(first, filmOf(300));

  await expect(lanesLeft(tasks)).resolves.toEqual([]);
});
