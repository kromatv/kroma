import { describe, expect, it } from 'vitest';
import { UserId } from '../accounts';
import { ItemId } from '../media';
import { checkEndpoint, type Endpoint } from '../../endpoints.fixture';
import { recordingClient } from '../../kroma-client.fixture';
import { PeerId, RoomId, RoomKey } from './ids';

const room = RoomId.parse('r-1');
const ana = UserId.parse('u-ana');
const film = ItemId.parse('film-1');
const anaPhone = PeerId.parse('ana-phone');
const leoTv = PeerId.parse('leo-tv');

const ROOM = {
  id: 'r-1',
  itemId: 'film-1',
  phase: 'playing',
  anchor: { positionMs: 1000, atServerMs: 1_766_229_000_000 },
  seq: 4,
  members: [{ userId: 'u-ana', name: 'Ana', state: 'watching' }],
};

describe('the together endpoints', () => {
  it.each<Endpoint>([
    {
      name: 'people',
      call: (c) => c.together.people(film),
      method: 'GET',
      path: '/together/people?itemId=film-1',
    },
    { name: 'rooms', call: (c) => c.together.rooms(), method: 'GET', path: '/together/rooms' },
    {
      name: 'room',
      call: (c) => c.together.room(room),
      method: 'GET',
      path: '/together/rooms/r-1',
    },
    {
      name: 'start',
      call: (c) => c.together.start({ itemId: film, invite: [ana], positionMs: 5000 }),
      method: 'POST',
      path: '/together/rooms',
      body: { itemId: 'film-1', invite: ['u-ana'], positionMs: 5000 },
    },
    {
      name: 'join',
      call: (c) => c.together.join(room),
      method: 'POST',
      path: '/together/rooms/r-1/join',
    },
    {
      name: 'join, holding the key of its link',
      call: (c) => c.together.join(room, RoomKey.parse('k-1')),
      method: 'POST',
      path: '/together/rooms/r-1/join',
      body: { key: 'k-1' },
    },
    {
      name: 'link',
      call: (c) => c.together.link(room),
      method: 'POST',
      path: '/together/rooms/r-1/link',
    },
    {
      name: 'leave',
      call: (c) => c.together.leave(room),
      method: 'POST',
      path: '/together/rooms/r-1/leave',
    },
    {
      name: 'leave, naming the device that closed',
      call: (c) => c.together.leave(room, anaPhone),
      method: 'POST',
      path: '/together/rooms/r-1/leave',
      body: { seat: anaPhone },
    },
    {
      name: 'sit',
      call: (c) => c.together.sit(room, anaPhone),
      method: 'PUT',
      path: '/together/rooms/r-1/seat',
      body: { seat: anaPhone },
    },
    {
      name: 'invite',
      call: (c) => c.together.invite(room, [ana]),
      method: 'POST',
      path: '/together/rooms/r-1/invite',
      body: { userIds: ['u-ana'] },
    },
    {
      name: 'decline',
      call: (c) => c.together.decline(room),
      method: 'POST',
      path: '/together/rooms/r-1/decline',
    },
    {
      name: 'command',
      call: (c) => c.together.command(room, { type: 'pause', seq: 4, positionMs: 61_250 }),
      method: 'POST',
      path: '/together/rooms/r-1/commands',
      body: { type: 'pause', seq: 4, positionMs: 61_250 },
    },
    {
      name: 'watch',
      call: (c) => c.together.watch(room, { itemId: film, seq: 4 }),
      method: 'POST',
      path: '/together/rooms/r-1/watch',
      body: { itemId: 'film-1', seq: 4 },
    },
    {
      name: 'report',
      call: (c) => c.together.report(room, { state: 'stalled', seq: 4 }),
      method: 'POST',
      path: '/together/rooms/r-1/report',
      body: { state: 'stalled', seq: 4 },
    },
    {
      name: 'react',
      call: (c) => c.together.react(room, 'heart'),
      method: 'POST',
      path: '/together/rooms/r-1/reactions',
      body: { reaction: 'heart' },
    },
    {
      name: 'message',
      call: (c) => c.together.message(room, 'On revient au début ?'),
      method: 'POST',
      path: '/together/rooms/r-1/messages',
      body: { text: 'On revient au début ?' },
    },
    {
      name: 'call',
      call: (c) => c.together.call(room, { peer: anaPhone, mic: true, camera: false }),
      method: 'PUT',
      path: '/together/rooms/r-1/call',
      body: { peer: 'ana-phone', mic: true, camera: false },
    },
    {
      name: 'signal',
      call: (c) =>
        c.together.signal(room, {
          from: leoTv,
          to: { userId: ana, peer: anaPhone },
          signal: { type: 'candidate', candidate: null },
        }),
      method: 'POST',
      path: '/together/rooms/r-1/call/signals',
      body: {
        from: 'leo-tv',
        to: { userId: 'u-ana', peer: 'ana-phone' },
        signal: { type: 'candidate', candidate: null },
      },
    },
    {
      name: 'iceServers',
      call: (c) => c.together.iceServers(room),
      method: 'GET',
      path: '/together/rooms/r-1/call/ice-servers',
    },
    {
      name: 'speaking',
      call: (c) => c.together.speaking(room, { speaking: true }),
      method: 'POST',
      path: '/together/rooms/r-1/call/speaking',
      body: { speaking: true },
    },
  ])('$name', checkEndpoint);
});

describe('sending a command', () => {
  it('resolves with the room the server holds after it', async () => {
    const { client } = recordingClient(() => ({ json: { ...ROOM, phase: 'paused', seq: 5 } }));

    const after = await client.together.command(room, { type: 'pause', seq: 4, positionMs: 1000 });

    expect(after).toMatchObject({ phase: 'paused', seq: 5 });
  });
});

describe('moving the room on', () => {
  it('resolves with the room on the next title', async () => {
    const answer = { ...ROOM, itemId: 'ep-2', phase: 'starting', seq: 5 };
    const { client } = recordingClient(() => ({ json: answer }));

    const after = await client.together.watch(room, { itemId: ItemId.parse('ep-2'), seq: 4 });

    expect(after).toMatchObject({ itemId: 'ep-2', phase: 'starting', seq: 5 });
  });
});

describe('taking a part in the call', () => {
  it('resolves with the room that shows the part', async () => {
    const call = { peer: 'ana-phone', mic: true, camera: false };
    const answer = { ...ROOM, seq: 5, members: [{ ...ROOM.members[0], call }] };
    const { client } = recordingClient(() => ({ json: answer }));

    const after = await client.together.call(room, { peer: anaPhone, mic: true, camera: false });

    expect(after.members[0]?.call).toEqual(call);
  });
});

describe('finding where to reach the call', () => {
  it('resolves with the servers as RTCPeerConnection takes them', async () => {
    const answer = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478'] }] };
    const { client } = recordingClient(() => ({ json: answer }));

    const servers = await client.together.iceServers(room);

    expect(servers).toEqual(answer);
  });
});
