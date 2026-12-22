import { KromaApiError } from '@kromatv/client';
import { Watcher } from '@kromatv/client/together';
import { describe, expect, it, vi } from 'vitest';
import { RoomPresence } from './room-presence';
import { joined, ME, roomFrame, server, socket } from './room-session.fixture';
import { room } from './together.fixture';

const ANA = Watcher.parse({ userId: 'u-ana', name: 'Ana' });
const HERE = room({
  seq: 3,
  members: [
    { ...ME, state: 'watching' },
    { ...ANA, state: 'watching' },
  ],
});

function beside(api = server(HERE), wire = socket()) {
  const presence = new RoomPresence({
    client: api.client,
    room: HERE,
    viewer: ME.userId,
    listen: wire.listen,
  });
  presence.start();
  return { presence, ...api, ...wire };
}

const said = (text: string) => ({
  type: 'together.message',
  roomId: HERE.id,
  by: ANA,
  text,
  atMs: 5,
});

describe('a person beside the screen they watch on', () => {
  it('takes no seat and reports nothing, so the screen that plays keeps its place', () => {
    const { open, together } = beside();

    open();

    expect([together.sit, together.report].map(({ mock }) => mock.calls)).toEqual([[], []]);
  });

  it('follows the room as the others change it', () => {
    const { presence, send } = beside();
    const paused = { ...HERE, phase: 'paused', seq: 4 };

    send(roomFrame(paused, { by: ANA, kind: 'pause' }));

    expect(presence.snapshot().room).toMatchObject({ phase: 'paused', seq: 4 });
  });

  it('reads the room again when its socket opens again', async () => {
    const api = server({ ...HERE, seq: 9 });
    const { presence, open } = beside(api);

    open();
    await vi.waitFor(() => expect(presence.snapshot().room.seq).toBe(9));

    expect(api.together.room).toHaveBeenCalledWith(HERE.id);
  });

  it('is over once the person watches no more', () => {
    const { presence, send, feed } = beside();

    send(roomFrame({ ...HERE, members: [ANA], seq: 4 }, { by: ME, kind: 'leave' }));

    expect([presence.snapshot().room.phase, feed.listening]).toEqual(['ended', 0]);
  });

  it('is over once the server knows the room no more', async () => {
    const api = server(HERE);
    api.together.room.mockRejectedValue(new KromaApiError(404, 'gone'));
    const { presence, open } = beside(api);

    open();

    await vi.waitFor(() => expect(presence.snapshot().room.phase).toBe('ended'));
  });

  it('leaves for the person, whichever screen they watch on', async () => {
    const { presence, together } = beside();

    await presence.leave();

    expect(together.leave).toHaveBeenCalledWith(HERE.id);
    expect(presence.snapshot().room.phase).toBe('ended');
  });

  it('sends a reaction and a message, and keeps both as the person said them', async () => {
    const { presence, together } = beside();

    await presence.react('heart');
    await presence.message(' Wow ', ME);

    expect(together.react).toHaveBeenCalledWith(HERE.id, 'heart');
    expect(together.message).toHaveBeenCalledWith(HERE.id, 'Wow');
    expect(presence.chat.snapshot().entries).toMatchObject([
      { reaction: 'heart' },
      { text: 'Wow' },
    ]);
  });

  it('goes on with what was said while this device played', () => {
    const player = joined(HERE);
    player.send(said('Before'));
    player.session.handOver();

    const { presence, send } = beside(player);
    send(said('After'));

    expect(presence.chat.snapshot().entries).toMatchObject([{ text: 'Before' }, { text: 'After' }]);
  });

  it('lets go of the socket once stopped', () => {
    const { presence, feed } = beside();

    presence.stop();

    expect(feed.listening).toBe(0);
  });
});
