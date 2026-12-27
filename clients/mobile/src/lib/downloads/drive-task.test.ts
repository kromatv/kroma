import { beforeEach, describe, expect, it, vi } from 'vitest';
import { drive, fakeTask, settle } from './drive-task.fixture';

beforeEach(() => {
  vi.useFakeTimers();
});

describe('a task that runs', () => {
  it('starts, and ends the transfer when it is done', async () => {
    const fake = fakeTask();
    const { settled, ended } = drive(fake);

    fake.answers({ 'Content-Type': 'video/mp4' });
    fake.ends();
    await settle();

    expect(fake.calls).toEqual(['start']);
    expect(ended).toEqual(['i1']);
    expect(settled.how).toBe('done');
  });

  it.each([
    { what: 'the size the server gives', downloaded: 250, total: 500, shown: 0.5 },
    { what: 'the size it expects without one', downloaded: 250, total: -1, shown: 0.25 },
    { what: 'the size it expects of an empty one', downloaded: 250, total: 0, shown: 0.25 },
    { what: 'all of it, never quite there', downloaded: 999, total: 1000, shown: 0.99 },
  ])('shows how far it is of $what', ({ downloaded, total, shown }) => {
    const fake = fakeTask();
    const { progress } = drive(fake);

    fake.moves(downloaded, total);

    expect(progress).toEqual([shown]);
  });

  it.each([
    { what: 'the size the server gives', total: 500, of: 500 },
    { what: 'the size it expects without one', total: -1, of: 1000 },
  ])('counts the bytes that arrived, of $what', ({ total, of }) => {
    const fake = fakeTask();
    const { carried } = drive(fake);

    fake.moves(250, total);

    expect(carried).toEqual([{ done: 250, total: of }]);
  });

  it('counts what arrived with the app asleep once the task is done', () => {
    const fake = fakeTask();
    const { carried } = drive(fake);

    fake.moves(250, 500);
    fake.ends(500);

    expect(carried).toEqual([
      { done: 250, total: 500 },
      { done: 500, total: 500 },
    ]);
  });

  it('counts nothing for a task that ends without saying its size', () => {
    const fake = fakeTask();
    const { carried } = drive(fake);

    fake.ends(0);

    expect(carried).toEqual([]);
  });

  it.each([null, 0])('shows nothing while no size is known (%s)', (estimatedTotal) => {
    const fake = fakeTask();
    const { progress } = drive(fake, { estimatedTotal });

    fake.moves(250, 0);

    expect(progress).toEqual([-1]);
  });
});

describe('an answer that is no film', () => {
  it('stops the task and fails', async () => {
    const fake = fakeTask();
    const { settled } = drive(fake);

    fake.answers({ 'content-type': 'text/html' });
    await settle();

    expect(fake.calls).toEqual(['start', 'stop']);
    expect(settled).toEqual({
      how: 'failed',
      error: new Error('not a media response: text/html'),
    });
  });

  it.each([
    [{ 'Content-Type': 'application/octet-stream' }],
    [{ 'CONTENT-TYPE': 'video/x-matroska' }],
    [{ 'Content-Type': null }],
    [{}],
  ])('is not what %o says', async (headers) => {
    const fake = fakeTask();
    const { settled } = drive(fake);

    fake.answers(headers);
    await settle();

    expect(settled.how).toBe('running');
  });
});

describe('a task that dies', () => {
  it.each([
    ['The request timed out.', -1001],
    ['cannot find host', -1003],
    ['cannot connect to host', -1004],
    ['lost', -1005],
    ['offline', -1009],
    ['data not allowed', -1020],
    ['unknown', 1000],
    ['http data', 1004],
    ['cannot resume', 1008],
    ['busy', 503],
    ['HTTP response not valid: 503', 0],
    ['Service Unavailable', 0],
    ['Network is unreachable', 0],
    ['Connection reset', 0],
    ['no internet', 0],
    ['read timeout', 0],
    ['read timed out', 0],
    ['host unreachable', 0],
    ['ECONNRESET', 0],
    ['ETIMEDOUT', 0],
    ['ENETDOWN', 0],
    ['Socket closed', 0],
  ])('waits for the network after "%s" (%i)', async (error, errorCode) => {
    const fake = fakeTask();
    const { settled } = drive(fake);

    fake.dies(error, errorCode);
    await settle();

    expect(settled.how).toBe('interrupted');
  });

  it('fails with the reason and its code for anything else', async () => {
    const fake = fakeTask();
    const { settled } = drive(fake);

    fake.dies('disk full (5031)', 1006);
    await settle();

    expect(settled).toEqual({ how: 'failed', error: new Error('disk full (5031) (code 1006)') });
  });
});
