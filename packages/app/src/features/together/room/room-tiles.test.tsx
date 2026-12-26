import { UserId } from '@kromatv/client/accounts';
import { RoomMember } from '@kromatv/client/together';
import type { FacePictureProps, RoomSession } from '@kromatv/core';
import { RoomCallContext } from '@kromatv/core/react';
import { FakeCall, heldRoom, startedSession } from '@kromatv/core/test';
import { layout } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { drawn, member, press, VIEWER } from '#app/features/together/room/room-chrome.fixture';
import { RoomTiles } from '#app/features/together/room/room-tiles.component';

const ANA = UserId.parse('u-ana');
const STAGE = { width: 1000, height: 600 };

const CORNERS = {
  topLeft: [28, 21],
  topRight: [782, 21],
  bottomRight: [782, 489],
  bottomLeft: [28, 489],
};

const CLOCKWISE = [CORNERS.bottomRight, CORNERS.bottomLeft, CORNERS.topLeft, CORNERS.topRight];

const running: RoomSession[] = [];

function inCall(one: RoomMember, part: { camera: boolean }): RoomMember {
  return RoomMember.parse({ ...one, call: { peer: `t${one.userId}`, mic: true, ...part } });
}

const MAX = member('u-max', 'Max');

const EVERYONE = [
  inCall(MAX, { camera: true }),
  inCall(member('u-ana', 'Ana'), { camera: true }),
  inCall(member('u-ben', 'Ben'), { camera: false }),
];

function Face({ picture, mirrored }: Readonly<FacePictureProps>) {
  return <span data-testid={`${picture.id}${mirrored ? ' mirrored' : ''}`} />;
}

function memory(kept: Record<string, string> = {}) {
  const held = new Map(Object.entries(kept));
  return {
    getItem: (key: string) => held.get(key) ?? null,
    setItem: (key: string, value: string) => void held.set(key, value),
    removeItem: (key: string) => void held.delete(key),
  };
}

function InCall({ call, session }: Readonly<{ call: FakeCall; session: RoomSession }>) {
  return (
    <RoomCallContext value={call}>
      <RoomTiles session={session} viewer={VIEWER} />
    </RoomCallContext>
  );
}

function faces({ members = EVERYONE, deviceStore = memory(), FacePicture = Face } = {}) {
  const { session } = startedSession(heldRoom({ members }));
  running.push(session);
  const call = new FakeCall();
  drawn(<InCall call={call} session={session} />, { FacePicture, deviceStore });
  return { call, deviceStore };
}

const row = () => screen.getByRole('button', { name: 'Move the faces to another corner' });

const names = () => screen.queryAllByRole('img').map((tile) => tile.getAttribute('aria-label'));

function stage(): Element {
  const box = [...document.querySelectorAll('div')].find(
    (node) => Reflect.get(node, '__reactLayoutHandler') !== undefined,
  );
  if (!box) {
    throw new Error('no faces over the picture');
  }
  return box;
}

const measured = () => layout(stage(), STAGE);

function spot(): number[] {
  const glide = row().parentElement?.parentElement;
  return [...(glide?.style.transform ?? '').matchAll(/-?\d+/g)].map(Number);
}

interface Pointer {
  x: number;
  y: number;
  timeStamp: number;
}

function mouse(kind: string, node: Node, { x, y, timeStamp }: Pointer) {
  const at = { clientX: 500 + x, clientY: 300 + y, buttons: kind === 'mouseup' ? 0 : 1 };
  const event = new MouseEvent(kind, { bubbles: true, cancelable: true, ...at });
  Object.defineProperty(event, 'timeStamp', { value: timeStamp });
  fireEvent(node, event);
}

function carry(x: number, y: number) {
  const held = row();
  mouse('mousedown', held, { x: 0, y: 0, timeStamp: 1000 });
  mouse('mousemove', held, { x: Math.sign(x) * 6, y: Math.sign(y) * 6, timeStamp: 1010 });
  mouse('mousemove', document.body, { x, y, timeStamp: 2000 });
}

const letGo = (x: number, y: number) => mouse('mouseup', document.body, { x, y, timeStamp: 9000 });

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('the faces over the picture', () => {
  it('show everyone whose camera is on, the viewer last', () => {
    faces();

    measured();

    expect(names()).toEqual(['Ana', 'Max']);
  });

  it('show nothing while no camera is on', () => {
    faces({ members: [inCall(MAX, { camera: false }), member('u-ana', 'Ana')] });

    expect(document.querySelector('button, [role=button]')).toBeNull();
    expect(names()).toEqual([]);
  });

  it('move once the picture of someone comes, the viewer as in a mirror', () => {
    const { call } = faces();
    measured();
    const before = screen.queryByTestId('ana');

    call.see(
      new Map([
        [ANA, { id: 'ana' }],
        [VIEWER, { id: 'own' }],
      ]),
    );

    expect(before).toBeNull();
    expect(screen.getByTestId('ana')).toBeTruthy();
    expect(screen.getByTestId('own mirrored')).toBeTruthy();
  });

  it('stand at the top right', () => {
    faces();

    measured();

    expect(spot()).toEqual(CORNERS.topRight);
  });

  it('go to the next corner when pressed, and stay there on this device', () => {
    const { deviceStore } = faces();
    measured();

    act(() => press(row()));

    expect(spot()).toEqual(CORNERS.bottomRight);
    expect(deviceStore.getItem('kroma.together.faces')).toBe('bottomRight');
  });

  it('go round the picture clockwise, a corner a press', () => {
    faces();
    measured();

    const seen = CLOCKWISE.map(() => {
      act(() => press(row()));
      return spot();
    });

    expect(seen).toEqual(CLOCKWISE);
  });

  it('come back to the corner this device kept', () => {
    faces({ deviceStore: memory({ 'kroma.together.faces': 'bottomLeft' }) });

    measured();

    expect(spot()).toEqual(CORNERS.bottomLeft);
  });

  it('follow the pointer, then settle in the nearest corner', () => {
    faces();
    measured();

    carry(-600, 20);
    const held = spot();
    letGo(-600, 20);

    expect(held).toEqual([182, 41]);
    expect(spot()).toEqual(CORNERS.topLeft);
  });

  it('follow a pointer that leaves them in its first move', () => {
    faces();
    measured();

    mouse('mousedown', row(), { x: 0, y: 0, timeStamp: 1000 });
    mouse('mousemove', document.body, { x: -600, y: 20, timeStamp: 2000 });
    const held = spot();
    letGo(-600, 20);

    expect(held).toEqual([182, 41]);
    expect(spot()).toEqual(CORNERS.topLeft);
  });

  it('follow a pointer that was already down when it reached them', () => {
    faces();
    measured();

    mouse('mousedown', document.body, { x: 0, y: 0, timeStamp: 1000 });
    mouse('mousemove', row(), { x: 6, y: 0, timeStamp: 1010 });
    mouse('mousemove', document.body, { x: -594, y: 20, timeStamp: 2000 });

    expect(spot()).toEqual([182, 41]);
  });

  it('go back to their corner when the system takes the pointer, not when it opens a menu', () => {
    faces();
    measured();
    carry(-600, 20);

    fireEvent.contextMenu(row());
    const held = spot();
    fireEvent.dragStart(row());

    expect(held).toEqual([182, 41]);
    expect(spot()).toEqual(CORNERS.topRight);
  });

  it('stay where they are while the pointer barely moves', () => {
    faces();
    measured();

    mouse('mousedown', row(), { x: 0, y: 0, timeStamp: 1000 });
    mouse('mousemove', row(), { x: 4, y: 0, timeStamp: 1010 });
    const held = spot();
    letGo(4, 0);
    act(() => press(row()));

    expect(held).toEqual(CORNERS.topRight);
    expect(spot()).toEqual(CORNERS.bottomRight);
  });

  it('are not pressed by the drag that carries them, but by the next press', () => {
    faces();
    measured();

    carry(40, 10);
    letGo(40, 10);
    act(() => press(row()));
    const dropped = spot();
    act(() => press(row()));

    expect(dropped).toEqual(CORNERS.topRight);
    expect(spot()).toEqual(CORNERS.bottomRight);
  });
});
