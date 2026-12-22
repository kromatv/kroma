import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settle } from '../together.fixture';
import { ANA, callIn, ME, member, roomOf } from './call.fixture';

const PHONE = 'tphone';

const anaTalks = (mine?: string) => roomOf([member(ME, mine), member(ANA, 'tana')]);

async function hearing(held = anaTalks(), setup?: Parameters<typeof callIn>[1]) {
  const call = callIn(held, setup);
  call.call.start();
  await settle();
  return call;
}

async function besideTalking() {
  const held = await hearing(anaTalks(), { beside: true });
  await held.call.talk();
  await settle();
  return held;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the screen the person watches on', () => {
  it('plays the voices and asks for the faces', async () => {
    const { connections } = await hearing();

    expect(connections[0]).toMatchObject({ aloud: true, asked: [{ face: true }] });
  });

  it('goes silent while their phone s microphone is on, and keeps every connection', async () => {
    const { session, connections } = await hearing();

    session.set(anaTalks(PHONE));

    expect(connections).toHaveLength(1);
    expect(connections[0]).toMatchObject({ aloud: false, closed: false });
  });

  it('plays the voices again once that microphone is off', async () => {
    const { session, connections } = await hearing(anaTalks(PHONE));
    const before = connections[0]?.aloud;

    session.set(anaTalks());

    expect(before).toBe(false);
    expect(connections[0]?.aloud).toBe(true);
  });
});

describe('a device beside that screen', () => {
  it('hears nobody while its microphone is off, and still opens the call', async () => {
    const { call, connections } = await hearing(anaTalks(), { beside: true });

    expect(call.snapshot().open).toBe(true);
    expect(connections).toHaveLength(0);
  });

  it('plays the voices with no faces while its microphone is on', async () => {
    const { connections } = await besideTalking();

    expect(connections).toHaveLength(1);
    expect(connections[0]).toMatchObject({ aloud: true, asked: [{ face: false }] });
  });

  it('hangs up on them at once when its microphone goes off', async () => {
    const { call, connections } = await besideTalking();

    call.mute();

    expect(connections[0]?.closed).toBe(true);
  });

  it('stays quiet when someone starts talking while its microphone is off', async () => {
    const { session, connections } = await hearing(roomOf([member(ME), member(ANA)]), {
      beside: true,
    });

    session.set(anaTalks());

    expect(connections).toHaveLength(0);
  });

  it('plays nobody with its camera alone on', async () => {
    const { call, connections } = await hearing(anaTalks(), { beside: true });

    await call.show();

    expect(call.snapshot().camera).toBe('on');
    expect(connections).toHaveLength(0);
  });
});
