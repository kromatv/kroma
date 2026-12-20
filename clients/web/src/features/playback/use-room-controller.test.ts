// @vitest-environment jsdom
import type { PlayerController } from '@kromatv/ui';
import { RoomSession } from '@kromatv/core';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  heldRoom,
  roomServer,
  roomSocket,
  stillController,
} from '#web/features/playback/room.fixture';
import { useRoomController } from '#web/features/playback/use-room-controller.hook';
import { WebRoomPlayer } from '#web/features/playback/web-room-player';

const running: RoomSession[] = [];

function inRoom(over: Partial<PlayerController> = {}, positionSec = () => 40) {
  const held = heldRoom();
  const api = roomServer(held);
  const wire = roomSocket();
  const session = new RoomSession({
    client: api,
    room: held,
    player: new WebRoomPlayer(),
    listen: wire.listen,
  });
  session.start();
  running.push(session);
  const controller = stillController(over);
  const hook = renderHook(() => useRoomController(controller, session, positionSec));
  return { controller, hook, held, ...api, ...wire };
}

const controls = (hook: { result: { current: PlayerController } }) => hook.result.current;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('useRoomController', () => {
  it('hands the controller back as it is without a room', () => {
    const controller = stillController();

    const { result } = renderHook(() => useRoomController(controller, null, () => 0));

    expect(result.current).toBe(controller);
  });

  it('asks the room to pause when this player plays', () => {
    const { hook, commands, controller } = inRoom({ playing: true });

    controls(hook).togglePlay();

    expect(commands).toEqual([{ type: 'pause', seq: 4, positionMs: 0 }]);
    expect(controller.togglePlay).not.toHaveBeenCalled();
  });

  it('asks the room to play when this player is paused', () => {
    const { hook, commands } = inRoom({ playing: false });

    controls(hook).togglePlay();

    expect(commands).toEqual([{ type: 'play', seq: 4 }]);
  });

  it('asks the room to seek, in milliseconds', () => {
    const { hook, commands, controller } = inRoom();

    controls(hook).seekTo(62.5);

    expect(commands).toEqual([{ type: 'seek', seq: 4, positionMs: 62_500 }]);
    expect(controller.seekTo).not.toHaveBeenCalled();
  });

  it('keeps a seek a second short of the end of the title', () => {
    const { hook, commands } = inRoom({ dur: 100 });

    controls(hook).seekTo(500);

    expect(commands).toEqual([{ type: 'seek', seq: 4, positionMs: 99_000 }]);
  });

  it('keeps a seek at the start of a title one second long', () => {
    const { hook, commands } = inRoom({ dur: 1 });

    controls(hook).seekTo(5);

    expect(commands).toEqual([{ type: 'seek', seq: 4, positionMs: 0 }]);
  });

  it('keeps a seek at the start at the latest', () => {
    const { hook, commands } = inRoom();

    controls(hook).seekTo(-5);

    expect(commands).toEqual([{ type: 'seek', seq: 4, positionMs: 0 }]);
  });

  it('seeks anywhere ahead while the length of the title is unknown', () => {
    const { hook, commands } = inRoom({ dur: 0 });

    controls(hook).seekTo(500);

    expect(commands).toEqual([{ type: 'seek', seq: 4, positionMs: 500_000 }]);
  });

  it('skips from where this player is', () => {
    const { hook, commands, controller } = inRoom({}, () => 40);

    controls(hook).skip(-10);

    expect(commands).toEqual([{ type: 'seek', seq: 4, positionMs: 30_000 }]);
    expect(controller.skip).not.toHaveBeenCalled();
  });

  it('previews a drag on this screen alone', () => {
    const { hook, commands, controller } = inRoom();

    controls(hook).scrubPreview(70);

    expect(controller.scrubPreview).toHaveBeenCalledWith(70);
    expect(commands).toEqual([]);
  });

  it('asks the room to seek where a drag is dropped', () => {
    const { hook, commands } = inRoom();
    controls(hook).scrubPreview(70);

    controls(hook).scrubCommit();

    expect(commands).toEqual([{ type: 'seek', seq: 4, positionMs: 70_000 }]);
  });

  it('clears the preview of a dropped drag', () => {
    const { hook, controller } = inRoom();
    controls(hook).scrubPreview(70);

    controls(hook).scrubCommit();

    expect(controller.scrubPreview).toHaveBeenLastCalledWith(null);
    expect(controller.scrubCommit).not.toHaveBeenCalled();
  });

  it('asks nothing when nothing was dragged', () => {
    const { hook, commands, controller } = inRoom();

    controls(hook).scrubCommit();

    expect(commands).toEqual([]);
    expect(controller.scrubPreview).toHaveBeenCalledWith(null);
  });

  it('drops a drag once', () => {
    const { hook, commands } = inRoom();
    controls(hook).scrubPreview(70);
    controls(hook).scrubCommit();

    controls(hook).scrubCommit();

    expect(commands).toHaveLength(1);
  });

  it('keeps the speed normal in a room', () => {
    const { hook, controller } = inRoom({ rate: 1.5 });

    controls(hook).setRate(2);

    expect(controls(hook).rate).toBe(1);
    expect(controller.setRate).not.toHaveBeenCalled();
  });

  it('hides the speed row in a room', () => {
    const { hook } = inRoom({ rateSupported: true });

    expect(controls(hook).rateSupported).toBe(false);
  });

  it('leaves the sound and the rest to this person', () => {
    const { hook, controller } = inRoom();

    expect(controls(hook).setVolume).toBe(controller.setVolume);
    expect(controls(hook).setSubtitle).toBe(controller.setSubtitle);
  });

  it('hands the controls back once the room is over', () => {
    const { hook, controller, held, send } = inRoom();

    act(() => {
      send({ type: 'together.room', room: { ...held, phase: 'ended', seq: 5 } });
    });

    expect(controls(hook)).toBe(controller);
  });

  it('keeps asking the room while it goes on', () => {
    const { hook, controller, held, send } = inRoom();

    act(() => {
      send({ type: 'together.room', room: { ...held, phase: 'playing', seq: 5 } });
    });

    expect(controls(hook)).not.toBe(controller);
  });
});
