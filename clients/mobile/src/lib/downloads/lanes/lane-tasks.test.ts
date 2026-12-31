import { describe, expect, it, vi } from 'vitest';
import { fakeTask } from '../drive-task.fixture';
import { LaneTasks, type LaneTask } from './lane-tasks';

function lane(state: LaneTask['state'] = 'DOWNLOADING') {
  const fake = fakeTask(state);
  const task: LaneTask = { ...fake.task, bytesDownloaded: 0 };
  return {
    ...fake,
    task,
    carries: (bytes: number) => {
      task.bytesDownloaded = bytes;
      fake.moves(bytes, 0);
    },
    arrives: (bytes: number) => {
      task.bytesDownloaded = bytes;
      task.state = 'DONE';
      fake.ends(bytes);
    },
  };
}

function driven(arrived = 0) {
  const lanes = [lane(), lane()] as const;
  const whole = new LaneTasks(
    'i1',
    lanes.map(({ task }) => task),
    arrived,
  );
  const heard = { begin: vi.fn(), progress: vi.fn(), done: vi.fn(), error: vi.fn() };
  whole.begin(heard.begin);
  whole.progress(heard.progress);
  whole.done(heard.done);
  whole.error(heard.error);
  return { whole, lanes, heard };
}

const etag = (tag: string) => ({ 'Content-Type': 'video/mp4', ETag: tag });

describe('LaneTasks', () => {
  it('counts what every lane has carried, and the lanes on the phone already', () => {
    const { lanes, heard } = driven(1000);

    lanes[0].carries(30);
    lanes[1].carries(12);

    expect(heard.progress.mock.calls).toEqual([
      [{ bytesDownloaded: 1030, bytesTotal: 0 }],
      [{ bytesDownloaded: 1042, bytesTotal: 0 }],
    ]);
  });

  it('ends once, with the last lane', () => {
    const { whole, lanes, heard } = driven();

    lanes[1].arrives(40);
    const between = heard.done.mock.calls.length;
    lanes[0].arrives(50);

    expect(between).toBe(0);
    expect(heard.done).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ bytesDownloaded: 90 }),
    );
    expect(whole.state).toBe('DONE');
  });

  it('fails with the first lane that does, and stops the others', () => {
    const { lanes, heard } = driven();

    lanes[0].dies('gone', 404);

    expect(heard.error).toHaveBeenCalledExactlyOnceWith({ error: 'gone', errorCode: 404 });
    expect(lanes[1].calls).toEqual(['stop']);
  });

  it('goes on while its lanes are of one file, and fails when they are of two', () => {
    const { lanes, heard } = driven();

    lanes[0].answers(etag('"film-1-0.4.400000"'));
    lanes[1].answers(etag('"film-1-1.4.400000"'));
    const before = heard.error.mock.calls.length;
    lanes[1].answers(etag('"film-2-1.4.400000"'));

    expect(before).toBe(0);
    expect(heard.begin).toHaveBeenCalledTimes(3);
    expect(heard.error).toHaveBeenCalledTimes(1);
  });

  it('goes on when the server does not say which file a lane is of', () => {
    const { lanes, heard } = driven();

    lanes[0].answers(etag('"film-1-0.4.400000"'));
    lanes[1].answers({ 'Content-Type': 'video/mp4' });

    expect(heard.begin).toHaveBeenCalledTimes(2);
    expect(heard.error).not.toHaveBeenCalled();
  });

  it('starts every lane, and pauses and resumes those it concerns', async () => {
    const [moving, held, there] = [lane('DOWNLOADING'), lane('PAUSED'), lane('DONE')];
    const whole = new LaneTasks('i1', [moving.task, held.task, there.task]);

    await whole.pause();
    await whole.resume();
    await whole.stop();

    expect(moving.calls).toEqual(['pause', 'stop']);
    expect(held.calls).toEqual(['resume', 'stop']);
    expect(there.calls).toEqual(['stop']);
  });

  it.each([
    [['DONE', 'DONE'], 'DONE'],
    [['DONE', 'DOWNLOADING'], 'DOWNLOADING'],
    [['PAUSED', 'DOWNLOADING'], 'PAUSED'],
    [['DOWNLOADING', 'FAILED'], 'FAILED'],
    [['PENDING', 'PENDING'], 'PENDING'],
  ] as const)('is, of lanes that are %j, %s', (states, state) => {
    const whole = new LaneTasks(
      'i1',
      states.map((each) => lane(each).task),
    );

    expect(whole.state).toBe(state);
  });
});
