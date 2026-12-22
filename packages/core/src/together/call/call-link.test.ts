import type { Signal } from '@kromatv/client/together';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { scheduleTimeout } from '../timing';
import { FakeConnection, FakeVoice } from './call.fixture';
import { CallLink } from './call-link';

const PATH = { candidate: 'candidate:1 1 udp 1 192.168.1.20 5000 typ host', sdpMid: '0' };
const SENDING = { voice: new FakeVoice(), camera: null };

function linked() {
  const connection = new FakeConnection();
  const sent: Signal[] = [];
  const failed = vi.fn();
  const up = vi.fn();
  const face = vi.fn();
  const send = (signal: Signal) => sent.push(signal);
  const link = new CallLink({ connection, schedule: scheduleTimeout, send, failed, up, face });
  return { connection, sent, failed, up, face, link };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('its setup', () => {
  it('keeps a path that comes before the answer, and adds it once the answer came', async () => {
    const { connection, link } = linked();
    await link.path(PATH);
    const early = [...connection.paths];

    await link.accept('v=0 back');

    expect(early).toEqual([]);
    expect(connection.paths).toEqual([PATH]);
  });

  it('adds a path at once after the other side s description', async () => {
    const { connection, link } = linked();
    await link.answer('v=0 ana', SENDING);

    await link.path(PATH);

    expect(connection.paths).toEqual([PATH]);
  });

  it('needs nothing for the last path', async () => {
    const { connection, link } = linked();
    await link.accept('v=0 back');

    await link.path(null);

    expect(connection.paths).toEqual([]);
  });

  it('sends each path the connection finds, and the end of them', () => {
    const { connection, sent } = linked();

    connection.events?.path(PATH);
    connection.events?.path(null);

    expect(sent).toEqual([
      { type: 'candidate', candidate: PATH },
      { type: 'candidate', candidate: null },
    ]);
  });
});

describe('what it carries', () => {
  it('hands on the face it brings', () => {
    const { connection, face } = linked();

    connection.events?.face({ id: 'ana' });

    expect(face).toHaveBeenCalledWith({ id: 'ana' });
  });

  it('outlives a connection that cannot change what it sends', async () => {
    const { connection, link } = linked();
    connection.send = () => Promise.reject(new Error('closed'));
    connection.limit = () => Promise.reject(new Error('closed'));

    const changed = Promise.all([link.send(SENDING), link.limit(1)]);

    await expect(changed).resolves.toEqual([undefined, undefined]);
  });
});

describe('where it stands', () => {
  it('says at once that it is up, and that it failed', () => {
    const { connection, up, failed } = linked();

    connection.events?.state('up');
    connection.events?.state('failed');

    expect(up).toHaveBeenCalledOnce();
    expect(failed).toHaveBeenCalledOnce();
  });

  it('gives up on an offer nobody answered for ten seconds', async () => {
    const { link, failed } = linked();

    await link.offer();
    await vi.advanceTimersByTimeAsync(9_999);
    const early = failed.mock.calls.length;
    await vi.advanceTimersByTimeAsync(1);

    expect(early).toBe(0);
    expect(failed).toHaveBeenCalledOnce();
  });

  it('gives up on a connection down for four seconds', async () => {
    const { connection, link, failed } = linked();
    await link.offer();
    connection.events?.state('up');

    connection.events?.state('broken');
    await vi.advanceTimersByTimeAsync(4_000);

    expect(failed).toHaveBeenCalledOnce();
  });

  it('keeps a connection that came back before that', async () => {
    const { connection, link, failed } = linked();
    await link.offer();

    connection.events?.state('broken');
    connection.events?.state('up');
    await vi.advanceTimersByTimeAsync(60_000);

    expect(failed).not.toHaveBeenCalled();
  });

  it('leaves it to the listener to give up on a connection that is down', async () => {
    const { connection, link, failed } = linked();
    await link.answer('v=0 ana', SENDING);

    connection.events?.state('broken');
    await vi.advanceTimersByTimeAsync(60_000);

    expect(failed).not.toHaveBeenCalled();
  });

  it('gives up on nothing once closed', async () => {
    const { link, failed } = linked();
    await link.offer();

    link.close();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(failed).not.toHaveBeenCalled();
  });
});
