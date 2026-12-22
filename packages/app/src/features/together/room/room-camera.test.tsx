// @vitest-environment jsdom

import type { DeviceState } from '@kromatv/core';
import { RoomCallContext } from '@kromatv/core/react';
import { FakeCall } from '@kromatv/core/test';
import { act, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomCamera } from '#app/features/together/room/room-camera.component';
import { drawn, press } from '#app/features/together/room/room-chrome.fixture';

const NoFace = () => null;

function InCall({ call }: Readonly<{ call: FakeCall }>) {
  return (
    <RoomCallContext value={call}>
      <RoomCamera />
    </RoomCallContext>
  );
}

function inCall(answer: DeviceState = 'on') {
  const call = new FakeCall();
  call.answer = answer;
  drawn(<InCall call={call} />, { FacePicture: NoFace });
  return call;
}

const camera = () => screen.queryByRole('button', { name: 'Camera' });

const pressCamera = () =>
  act(async () => {
    const button = camera();
    if (button) {
      press(button);
    }
    await Promise.resolve();
  });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

describe('the camera button of a player in a room', () => {
  it('draws nothing outside a call', () => {
    drawn(<RoomCamera />, { FacePicture: NoFace });

    expect(camera()).toBeNull();
  });

  it('draws nothing while the server takes no calls in the room', () => {
    const call = inCall();

    call.close();

    expect(camera()).toBeNull();
  });

  it('draws nothing on a shell that shows no faces', () => {
    drawn(<InCall call={new FakeCall()} />);

    expect(camera()).toBeNull();
  });

  it('turns the camera on when pressed, and off again at once', async () => {
    const call = inCall();
    const before = camera()?.getAttribute('aria-pressed');

    await pressCamera();
    const on = camera()?.getAttribute('aria-pressed');
    await pressCamera();

    expect([before, on, camera()?.getAttribute('aria-pressed')]).toEqual([
      'false',
      'true',
      'false',
    ]);
    expect(call.show).toHaveBeenCalledOnce();
    expect(call.hide).toHaveBeenCalledOnce();
  });

  it('says that the room has as many cameras as it takes', async () => {
    inCall('full');

    await pressCamera();

    expect(screen.getByText('Four cameras are already on, the most a room can have.')).toBeTruthy();
    expect(camera()?.getAttribute('aria-pressed')).toBe('false');
  });

  it('says that another app holds the camera', async () => {
    inCall('busy');

    await pressCamera();

    expect(screen.getByRole('dialog').textContent).toContain('camera');
  });
});
