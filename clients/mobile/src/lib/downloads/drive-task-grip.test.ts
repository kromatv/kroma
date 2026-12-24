import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drive, type Fake, fakeTask, settle } from './drive-task.fixture';
import { type TransferHandle, TransferInterrupted } from './transfer-hooks';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the grip on a task', () => {
  it('stops it on a cancel', async () => {
    const fake = fakeTask();
    const { settled, handle } = drive(fake);

    handle.cancel();
    await settle();

    expect(fake.calls).toEqual(['start', 'stop']);
    expect(settled).toEqual({ how: 'failed', error: new Error('cancelled') });
  });

  it('never starts a task that was cancelled before it existed', async () => {
    const fake = fakeTask();
    const { settled } = drive(fake, { accepted: false });
    await settle();

    expect(fake.calls).toEqual(['stop']);
    expect(settled.error).toEqual(new Error('cancelled'));
  });

  it('waits as long as the viewer pauses it, then goes on', async () => {
    const fake = fakeTask();
    const { settled, handle } = drive(fake);

    handle.pause();
    await vi.advanceTimersByTimeAsync(3_600_000);
    handle.resume();
    fake.moves(1, 2);
    await vi.advanceTimersByTimeAsync(3_600_000);

    expect(fake.calls).toEqual(['start', 'pause', 'resume']);
    expect(settled.how).toBe('running');
  });

  it('gives up on a resume that moves no byte in twenty seconds', async () => {
    const fake = fakeTask();
    const { settled, handle } = drive(fake);
    handle.pause();
    handle.resume();

    await vi.advanceTimersByTimeAsync(19_999);
    const before = settled.how;
    await vi.advanceTimersByTimeAsync(1);

    expect(before).toBe('running');
    expect(settled).toEqual({
      how: 'interrupted',
      error: new TransferInterrupted('resume moved no bytes'),
    });
    expect(fake.calls).toEqual(['start', 'pause', 'resume', 'stop']);
  });

  it.each([
    ['paused again', (_fake: Fake, handle: TransferHandle) => handle.pause()],
    ['done', (fake: Fake) => fake.ends()],
    ['dead', (fake: Fake) => fake.dies('disk full', 1006)],
    ['cancelled', (_fake: Fake, handle: TransferHandle) => handle.cancel()],
  ])('no longer watches a resume once the task is %s', async (_how, act) => {
    const fake = fakeTask();
    const { handle } = drive(fake);
    handle.resume();
    act(fake, handle);
    const before = [...fake.calls];

    await vi.advanceTimersByTimeAsync(60_000);

    expect(fake.calls).toEqual(before);
  });

  it('watches the last of two resumes', async () => {
    const fake = fakeTask();
    const { settled, handle } = drive(fake);
    handle.resume();
    await vi.advanceTimersByTimeAsync(15_000);
    handle.resume();

    await vi.advanceTimersByTimeAsync(15_000);

    expect(settled.how).toBe('running');
  });

  it('is interrupted when the platform refuses the resume', async () => {
    const fake = fakeTask();
    const { settled, handle } = drive(fake);
    fake.task.resume.mockRejectedValue('no resume data');

    handle.resume();
    await settle();

    expect(settled.how).toBe('interrupted');
    expect(settled.error).toEqual(new TransferInterrupted('no resume data'));
  });

  it('survives a platform that can neither pause nor stop', async () => {
    const fake = fakeTask();
    const { settled, handle } = drive(fake);
    fake.task.pause.mockRejectedValue(new Error('no'));
    fake.task.stop.mockRejectedValue(new Error('no'));

    handle.pause();
    handle.cancel();
    await settle();

    expect(settled.error).toEqual(new Error('cancelled'));
  });
});

describe('a task taken back after the app was closed', () => {
  it.each(['DOWNLOADING', 'PAUSED'] as const)('is not started again when %s', async (state) => {
    const fake = fakeTask(state);
    const { settled } = drive(fake, { fresh: false });
    await settle();

    expect(fake.calls).toEqual([]);
    expect(settled.how).toBe('running');
  });

  it('is done when it finished before anyone listened', async () => {
    const fake = fakeTask('DONE');
    const { settled } = drive(fake, { fresh: false });
    await settle();

    expect(settled.how).toBe('done');
  });

  it.each(['FAILED', 'STOPPED'] as const)('is tried again when it %s alone', async (state) => {
    const fake = fakeTask(state);
    const { settled } = drive(fake, { fresh: false });
    await settle();

    expect(settled).toEqual({
      how: 'interrupted',
      error: new TransferInterrupted('transfer died while unattended'),
    });
  });
});
