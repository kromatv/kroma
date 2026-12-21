import type { Signal } from '@kromatv/client/together';
import { describe, expect, it } from 'vitest';
import { FakeConnection, FakeVoice } from './call.fixture';
import { CallLink } from './call-link';

const PATH = { candidate: 'candidate:1 1 udp 1 192.168.1.20 5000 typ host', sdpMid: '0' };

function linked() {
  const connection = new FakeConnection();
  const sent: Signal[] = [];
  const failures: number[] = [];
  const link = new CallLink(
    connection,
    (signal) => sent.push(signal),
    () => failures.push(1),
  );
  return { connection, sent, failures, link };
}

describe('CallLink', () => {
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
    await link.answer('v=0 ana', new FakeVoice());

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

  it('says once the connection failed', () => {
    const { connection, failures } = linked();

    connection.events?.failed();

    expect(failures).toEqual([1]);
  });
});
