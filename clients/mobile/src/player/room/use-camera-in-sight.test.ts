// @vitest-environment jsdom
import type { RoomCall } from '@kromatv/core';
import { FakeCall } from '@kromatv/core/test';
import { act, renderHook } from '@testing-library/react';
import { AppState, type AppStateStatus } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCameraInSight } from '#mobile/player/room/use-camera-in-sight.hook';

const heeding = new Set<(now: AppStateStatus) => void>();

function app(now: AppStateStatus): void {
  act(() => heeding.forEach((heed) => heed(now)));
}

async function showing() {
  const fake = new FakeCall();
  const call: RoomCall = Reflect.construct(function CallOfRoom() {
    return fake;
  }, []);
  const hook = renderHook(() => useCameraInSight(call));
  await act(() => fake.show());
  fake.show.mockClear();
  return { fake, hook };
}

beforeEach(() => {
  vi.spyOn(AppState, 'addEventListener').mockImplementation((_type, heed) => {
    heeding.add(heed);
    return { remove: () => heeding.delete(heed) };
  });
});

afterEach(() => {
  heeding.clear();
  vi.restoreAllMocks();
});

describe('useCameraInSight', () => {
  it('turns the camera off as the person leaves the app, and on as they come back', async () => {
    const { fake } = await showing();

    app('inactive');
    const covered = fake.snapshot().camera;
    app('background');
    const gone = fake.snapshot().camera;
    app('active');

    expect([covered, gone]).toEqual(['on', 'off']);
    expect(fake.show).toHaveBeenCalledOnce();
  });

  it('leaves off a camera that was off', async () => {
    const { fake } = await showing();
    act(() => fake.hide());

    app('background');
    app('active');

    expect(fake.show).not.toHaveBeenCalled();
  });

  it('turns it on once, and not again the next time the app comes forward', async () => {
    const { fake } = await showing();
    app('background');
    app('active');
    act(() => fake.hide());

    app('active');

    expect(fake.show).toHaveBeenCalledOnce();
  });

  it('heeds nothing outside a room, and stops with the player', async () => {
    renderHook(() => useCameraInSight(null));
    const outside = heeding.size;
    const { hook } = await showing();
    const inside = heeding.size;

    hook.unmount();

    expect([outside, inside, heeding.size]).toEqual([0, 1, 0]);
  });
});
