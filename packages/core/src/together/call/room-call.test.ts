import { UserId } from '@kromatv/client/accounts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { settle } from '../together.fixture';
import type { CallRefusal } from './call-media';
import { RoomCall } from './room-call';
import { stayingOpen } from './staying-open';
import {
  ANA,
  callIn,
  FakeCamera,
  FakeVoice,
  ME,
  member,
  NAME,
  peer,
  roomOf,
  seen,
  signalFrame,
  speakingFrame,
} from './call.fixture';

const talking = () => roomOf([member(ME), member(ANA, 'tana')]);
const quiet = () => roomOf([member(ME), member(ANA)]);
const offerFromAna = signalFrame(peer(ANA, 'lana'), `t${NAME}`, { type: 'offer', sdp: 'v=0 ana' });

async function started(held = quiet(), setup?: Parameters<typeof callIn>[1]) {
  const call = callIn(held, setup);
  call.call.start();
  await settle();
  return call;
}

async function talkingNow(setup?: Parameters<typeof callIn>[1]) {
  const call = await started(quiet(), setup);
  await call.call.talk();
  await settle();
  return call;
}

async function showingNow(setup?: Parameters<typeof callIn>[1]) {
  const call = await started(quiet(), setup);
  await call.call.show();
  return call;
}

async function pressedOpening(setup?: Parameters<typeof callIn>[1]) {
  const { options, ...rest } = callIn(quiet(), { allowed: true, ...setup });
  const opening: ((opened: FakeCamera | CallRefusal) => void)[] = [];
  const camera = () => new Promise<FakeCamera | CallRefusal>((resolve) => opening.push(resolve));
  const media = { ...options.media, camera };
  const call = new RoomCall({ ...options, name: () => NAME, media });
  call.start();
  await settle();
  void call.show();
  await settle();
  return { ...rest, call, opens: opening[0] ?? expect.fail('the camera never opened') };
}

beforeEach(() => {
  vi.useFakeTimers();
});

describe('hearing the others', () => {
  it('offers to the device of every other member who talks, once the server takes calls', async () => {
    const { call, connections, server } = await started(talking());

    expect(call.snapshot().open).toBe(true);
    expect(connections).toHaveLength(1);
    expect(server.signals[0]).toEqual({
      from: `l${NAME}`,
      to: peer(ANA, 'tana'),
      signal: { type: 'offer', sdp: 'v=0 offer' },
    });
  });

  it('never offers to a device of the viewer s own account', async () => {
    const { connections } = await started(roomOf([member(ME, 'tphone'), member(ANA)]));

    expect(connections).toHaveLength(0);
  });

  it('hangs up on a member once they stop talking', async () => {
    const { session, connections } = await started(talking());

    session.set(quiet());

    expect(connections[0]?.closed).toBe(true);
  });

  it('takes the answer of the talker it offered to', async () => {
    const { feed, connections } = await started(talking());

    feed.send(signalFrame(peer(ANA, 'tana'), `l${NAME}`, { type: 'answer', sdp: 'v=0 back' }));
    await settle();

    expect(connections[0]?.accepted).toEqual(['v=0 back']);
  });

  it('stays closed on a server older than calls, and never opens the microphone', async () => {
    const { call, server } = await started(talking(), { old: true });
    await call.talk();

    expect(call.snapshot()).toMatchObject({ open: false, mic: 'off' });
    expect(server.parts).toEqual([]);
  });

  it('passes over a setup message for another room', async () => {
    const { feed, connections } = await talkingNow();

    feed.send({ ...offerFromAna, roomId: 'room-2' });
    await settle();

    expect(connections).toHaveLength(0);
  });
});

describe('the microphone', () => {
  it('starts off, and turned on takes a part in the call from this device', async () => {
    const { call, server } = await talkingNow();

    expect(call.snapshot().mic).toBe('on');
    expect(server.parts).toEqual([{ peer: `t${NAME}`, mic: true, camera: false }]);
  });

  it('says why it did not open, and the person keeps listening', async () => {
    const { call, server } = await talkingNow({ voice: 'refused' });

    expect(call.snapshot()).toMatchObject({ open: true, mic: 'refused' });
    expect(server.parts).toEqual([]);
  });

  it('answers a listener s offer with the voice while it is on', async () => {
    const { feed, connections, server } = await talkingNow();

    feed.send(offerFromAna);
    await settle();

    expect(connections[0]?.answered).toEqual(['v=0 ana']);
    expect(server.signals.at(-1)).toEqual({
      from: `t${NAME}`,
      to: peer(ANA, 'lana'),
      signal: { type: 'answer', sdp: stayingOpen('v=0 answer') },
    });
  });

  it('answers no offer while it is off', async () => {
    const { feed, connections } = await started();

    feed.send(offerFromAna);
    await settle();

    expect(connections).toHaveLength(0);
  });

  it('turned off closes the microphone and sends nothing at once, and ends the part', async () => {
    const voice = new FakeVoice();
    const { call, feed, connections, server } = await talkingNow({ voice });
    feed.send(offerFromAna);
    await settle();

    call.mute();
    await settle();

    expect(voice.stopped).toBe(true);
    expect(connections[0]?.sent.at(-1)).toEqual({ voice: null, camera: null });
    expect(server.parts.at(-1)).toEqual({ peer: `t${NAME}`, mic: false, camera: false });
  });

  it('goes off here once the person talks from another device, leaving that part alone', async () => {
    const voice = new FakeVoice();
    const { call, session, server } = await talkingNow({ voice });

    session.set(roomOf([member(ME, 'tphone'), member(ANA)]));

    expect(call.snapshot().mic).toBe('off');
    expect(voice.stopped).toBe(true);
    expect(server.parts).toHaveLength(1);
  });

  it('goes off again when the server refuses the part', async () => {
    const { call, server } = await started();
    server.client.together.call.mockRejectedValueOnce(new Error('gone'));

    await call.talk();
    await settle();

    expect(call.snapshot().mic).toBe('off');
  });

  it('opens once when turned on twice', async () => {
    const { call, server } = await started();

    await Promise.all([call.talk(), call.talk()]);
    await call.talk();
    await settle();

    expect(server.parts).toHaveLength(1);
  });

  it('closes a microphone that opened after the person turned it off', async () => {
    const voice = new FakeVoice();
    const { call } = await started(quiet(), { voice });

    const opening = call.talk();
    call.mute();
    await opening;

    expect(call.snapshot().mic).toBe('off');
    expect(voice.stopped).toBe(true);
  });
});

describe('the camera', () => {
  const BOTH_OFF = { peer: `t${NAME}`, mic: false, camera: false };

  it('starts off, and turned on takes a part and shows the person their own face', async () => {
    const { call, server } = await started();
    const before = call.snapshot().camera;

    await call.show();

    expect(before).toBe('off');
    expect(call.snapshot().camera).toBe('on');
    expect(call.snapshot().faces).toEqual(new Map([[ME, { id: 'own' }]]));
    expect(server.parts).toEqual([{ ...BOTH_OFF, camera: true }]);
  });

  it('turned off closes the camera at once and ends the part', async () => {
    const camera = new FakeCamera();
    const { call, server } = await showingNow({ camera });

    call.hide();
    await settle();

    expect(camera.stopped).toBe(true);
    expect(call.snapshot().faces.size).toBe(0);
    expect(server.parts.at(-1)).toEqual(BOTH_OFF);
  });

  it('turned on beside the microphone goes out on the connections there are', async () => {
    const { call, feed, connections, server } = await talkingNow();
    feed.send(offerFromAna);
    await settle();

    await call.show();

    expect(connections).toHaveLength(1);
    expect(connections[0]?.sent.at(-1)?.camera?.picture).toEqual({ id: 'own' });
    expect(server.parts.at(-1)).toEqual({ ...BOTH_OFF, mic: true, camera: true });
  });

  it('keeps the voice going when it goes off', async () => {
    const { call, feed, connections } = await talkingNow();
    await call.show();
    feed.send(offerFromAna);
    await settle();

    call.hide();
    await settle();

    expect(connections[0]?.closed).toBe(false);
    expect(connections[0]?.sent.at(-1)?.camera).toBeNull();
    expect(call.snapshot().mic).toBe('on');
  });

  it('goes off once the device takes it back', async () => {
    const { call, lost, server } = await showingNow();

    lost[0]?.();
    await settle();

    expect(call.snapshot().camera).toBe('off');
    expect(server.parts.at(-1)).toEqual(BOTH_OFF);
  });

  it('never opens while four others show their face', async () => {
    const four = ['a', 'b', 'c', 'd'].map((name) => seen(UserId.parse(name)));
    const { call, lost } = await started(roomOf([member(ME), ...four]));

    await call.show();

    expect(call.snapshot().camera).toBe('full');
    expect(lost).toHaveLength(0);
  });

  it('goes off again when the server finds the room full', async () => {
    const camera = new FakeCamera();
    const { call } = await showingNow({ camera, full: true });

    expect(call.snapshot().camera).toBe('full');
    expect(camera.stopped).toBe(true);
  });

  it('goes off again when the server refuses the part, and leaves the microphone on', async () => {
    const { call, server } = await talkingNow();
    server.client.together.call.mockRejectedValueOnce(new Error('gone'));

    await call.show();

    expect(call.snapshot()).toMatchObject({ camera: 'off', mic: 'on' });
  });

  it('is missing on a platform that shows no faces', async () => {
    const { options } = callIn(quiet());
    const call = new RoomCall({ ...options, media: { ...options.media, camera: undefined } });
    call.start();
    await settle();

    await call.show();

    expect(call.snapshot().camera).toBe('missing');
  });

  it('stays off on a server older than calls', async () => {
    const { call, lost } = await started(quiet(), { old: true });

    await call.show();

    expect(lost).toHaveLength(0);
  });
});

describe('a camera that opens with nothing to ask', () => {
  it('has the others connect while it opens, and sends them the picture once it is on', async () => {
    const { feed, connections, server, opens } = await pressedOpening();
    feed.send(offerFromAna);
    await settle();
    const before = [...(connections[0]?.sent ?? [])];

    opens(new FakeCamera());
    await settle();

    expect(server.parts).toEqual([{ peer: `t${NAME}`, mic: false, camera: true }]);
    expect(before).toEqual([{ voice: null, camera: null }]);
    expect(connections[0]?.sent.at(-1)?.camera?.picture).toEqual({ id: 'own' });
  });

  it('takes its part back when it does not open after all', async () => {
    const { call, server, opens } = await pressedOpening();

    opens('busy');
    await settle();

    expect(call.snapshot().camera).toBe('busy');
    expect(server.parts.map(({ camera }) => camera)).toEqual([true, false]);
  });

  it('is closed as it opens when the server found the room full meanwhile', async () => {
    const camera = new FakeCamera();
    const { call, opens } = await pressedOpening({ full: true });
    const answered = call.snapshot().camera;

    opens(camera);
    await settle();

    expect(answered).toBe('full');
    expect(camera.stopped).toBe(true);
    expect(call.snapshot().camera).toBe('full');
  });
});

describe('a camera that may have to ask first', () => {
  it.each([
    ['says so', false],
    ['cannot say', undefined],
  ])('takes no part before it opened, on a platform that %s', async (_platform, allowed) => {
    const { server, opens } = await pressedOpening({ allowed });
    const before = [...server.parts];

    opens(new FakeCamera());
    await settle();

    expect(before).toEqual([]);
    expect(server.parts).toEqual([{ peer: `t${NAME}`, mic: false, camera: true }]);
  });
});

async function silent(held = talking()) {
  const { options, ...rest } = callIn(held);
  const call = new RoomCall({ ...options, media: null });
  call.start();
  await settle();
  return { ...rest, call };
}

describe('a device that plays no voices', () => {
  it('marks who talks, and connects to nobody', async () => {
    const { call, feed, connections, server } = await silent();

    feed.send(speakingFrame(ANA, { speaking: true }));

    expect(call.snapshot()).toMatchObject({ open: false, speaking: new Set([ANA]) });
    expect(connections).toHaveLength(0);
    expect(server.client.together.iceServers).not.toHaveBeenCalled();
  });

  it('stops marking someone who turned their microphone off', async () => {
    const { call, feed, session } = await silent();
    feed.send(speakingFrame(ANA, { speaking: true }));

    session.set(quiet());

    expect(call.snapshot().speaking.size).toBe(0);
  });

  it('turns no microphone and no camera on', async () => {
    const { call, server } = await silent();

    await call.talk();
    await call.show();

    expect(call.snapshot()).toMatchObject({ mic: 'off', camera: 'off' });
    expect(server.parts).toEqual([]);
  });

  it('marks nobody and hears no more once it stopped', async () => {
    const { call, feed } = await silent();
    feed.send(speakingFrame(ANA, { speaking: true }));

    call.stop();

    expect(call.snapshot().speaking.size).toBe(0);
    expect(feed.feed.listening).toBe(0);
  });
});

describe('the faces of the others', () => {
  it('show while their camera is on', async () => {
    const { call, connections, session } = await started(roomOf([member(ME), seen(ANA)]));

    connections[0]?.events?.face({ id: 'ana' });
    const shown = call.snapshot().faces;
    session.set(quiet());

    expect(shown).toEqual(new Map([[ANA, { id: 'ana' }]]));
    expect(call.snapshot().faces.size).toBe(0);
  });
});

describe('someone who leaves the room', () => {
  it('stops hearing and seeing the person at once', async () => {
    const { feed, connections, session } = await talkingNow();
    feed.send(offerFromAna);
    await settle();

    session.set(roomOf([member(ME, `t${NAME}`)]));

    expect(connections[0]?.closed).toBe(true);
  });
});

describe('who is heard', () => {
  it('marks another member the room says is speaking, until they stop talking', async () => {
    const { call, feed, session } = await started(talking());

    feed.send(speakingFrame(ANA, { speaking: true }));
    feed.send(speakingFrame(ME, { speaking: true }));
    const heard = new Set(call.snapshot().speaking);
    session.set(quiet());

    expect(heard).toEqual(new Set([ANA]));
    expect(call.snapshot().speaking.size).toBe(0);
  });

  it('unmarks a member the room says stopped speaking', async () => {
    const { call, feed } = await started(talking());
    const speaking = { type: 'together.speaking', roomId: 'room-1', userId: ANA };

    feed.send({ ...speaking, speaking: true });
    feed.send({ ...speaking, speaking: false });

    expect(call.snapshot().speaking.size).toBe(0);
  });

  it('marks the person while their own voice is heard, and tells the room', async () => {
    const voice = new FakeVoice([0.4, 0.4, 0.4]);
    const { call, server } = await talkingNow({ voice });

    await vi.advanceTimersByTimeAsync(250);

    expect(call.snapshot().speaking).toEqual(new Set([ME]));
    expect(server.spoken).toEqual([true]);
  });
});

describe('its names', () => {
  it('are random hex unless given, one to talk by and one to listen by', async () => {
    const setup = callIn(talking());
    const call = new RoomCall({ ...setup.options });

    call.start();
    await settle();
    await call.talk();
    await settle();

    expect(setup.server.parts[0]?.peer).toMatch(/^t[0-9a-f]{16}$/);
    expect(setup.server.signals[0]?.from).toMatch(/^l[0-9a-f]{16}$/);
  });
});

describe('stopping', () => {
  it('before the server answered leaves the call closed', async () => {
    const { call, connections } = callIn(talking());

    call.start();
    call.stop();
    await settle();

    expect(call.snapshot().open).toBe(false);
    expect(connections).toHaveLength(0);
  });

  it('and starting again opens the call once', async () => {
    const { call, connections, feed } = callIn(talking());

    call.start();
    call.stop();
    call.start();
    await settle();

    expect(call.snapshot().open).toBe(true);
    expect(connections).toHaveLength(1);
    expect(feed.feed.listening).toBe(1);
  });

  it('hangs up and takes the part back', async () => {
    const { call, server, connections } = await talkingNow();

    call.stop();
    await settle();

    expect(call.snapshot()).toMatchObject({ open: false, mic: 'off' });
    expect(server.parts.at(-1)?.mic).toBe(false);
    expect(connections.every((connection) => connection.closed)).toBe(true);
  });

  it('happens on its own once the room ends', async () => {
    const { call, session, connections } = await started(talking());

    session.set(roomOf([member(ME), member(ANA, 'tana')], 'ended'));

    expect(call.snapshot().open).toBe(false);
    expect(connections[0]?.closed).toBe(true);
  });
});
