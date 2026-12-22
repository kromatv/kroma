// @vitest-environment jsdom

import { act, fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type HeardCall,
  RoomCallContext,
} from '#app/features/together/room/room-call-context.component';
import { HoldControlsContext } from '#app/features/together/room/controls-up.component';
import { FakeCall } from '#app/features/together/room/room-call.fixture';
import { drawn, press } from '#app/features/together/room/room-chrome.fixture';
import { RoomMic } from '#app/features/together/room/room-mic.component';

const HEADPHONES = "With headphones on, the others won't hear the film twice.";
const BLOCKED =
  'Your browser is blocking the microphone. Allow it in the site settings, from the icon next to the address.';

const KEPT_BY_DEVICE =
  "KROMA can't use the microphone. Allow it in this device's settings, under KROMA.";

function InCall({ call, headphones }: Readonly<{ call: HeardCall; headphones: boolean }>) {
  return (
    <RoomCallContext value={call}>
      <RoomMic headphones={headphones} />
    </RoomCallContext>
  );
}

function talking({
  headphones = true,
  openSettings,
}: { headphones?: boolean; openSettings?: () => void } = {}) {
  const call = new FakeCall();
  drawn(<InCall call={call} headphones={headphones} />, { openSettings });
  return call;
}

const mic = () => screen.getByRole('button', { name: 'Microphone' });

const pressMic = () =>
  act(async () => {
    press(mic());
    await Promise.resolve();
  });

async function blockedByDevice(openSettings?: () => void) {
  const call = talking({ openSettings });
  call.answer = 'settings';
  await pressMic();
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

describe('the microphone button of a player in a room', () => {
  it('draws nothing outside a call', () => {
    drawn(<RoomMic />);

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('draws nothing while the server takes no calls in the room', () => {
    const call = talking();

    call.close();

    expect(screen.queryByRole('button', { name: 'Microphone' })).toBeNull();
  });

  it('starts with the microphone off', () => {
    talking();

    expect(mic().getAttribute('aria-pressed')).toBe('false');
  });

  it('turns the microphone on when pressed', async () => {
    const call = talking();

    await pressMic();

    expect(call.talks).toBe(1);
    expect(mic().getAttribute('aria-pressed')).toBe('true');
  });

  it('turns the microphone off at once when pressed again', async () => {
    const call = talking();
    await pressMic();

    await pressMic();

    expect(call.mutes).toBe(1);
    expect(mic().getAttribute('aria-pressed')).toBe('false');
  });

  it('cannot be pressed while the microphone opens', async () => {
    const call = talking();
    call.answer = 'opening';

    await pressMic();

    expect(mic().getAttribute('aria-disabled')).toBe('true');
  });

  it('says where to allow the microphone the browser blocked', async () => {
    const call = talking();
    call.answer = 'refused';

    await pressMic();

    expect(screen.getByText(BLOCKED)).toBeTruthy();
  });

  it('says where to allow the microphone the device keeps from the app', async () => {
    await blockedByDevice();

    expect(screen.getByText(KEPT_BY_DEVICE)).toBeTruthy();
  });

  it('keeps saying so until the person closes it', async () => {
    await blockedByDevice();

    await act(() => vi.advanceTimersByTimeAsync(60_000));

    expect(screen.getByText(KEPT_BY_DEVICE)).toBeTruthy();
  });

  it('opens the settings that allow it, and has said enough', async () => {
    const openSettings = vi.fn();
    await blockedByDevice(openSettings);

    act(() => press(screen.getByRole('button', { name: 'Open settings' })));

    expect(openSettings).toHaveBeenCalledOnce();
    expect(screen.queryByText(KEPT_BY_DEVICE)).toBeNull();
  });

  it('keeps the controls around it up from what it says to its closing', async () => {
    const release = vi.fn();
    const hold = vi.fn(() => release);
    const call = new FakeCall();
    call.answer = 'settings';
    drawn(
      <HoldControlsContext value={hold}>
        <InCall call={call} headphones={false} />
      </HoldControlsContext>,
      { openSettings: () => undefined },
    );
    await pressMic();
    const whileShown = [hold.mock.calls.length, release.mock.calls.length];

    act(() => press(screen.getByRole('button', { name: 'Open settings' })));

    expect([...whileShown, release.mock.calls.length]).toEqual([1, 0, 1]);
  });

  it('offers no settings where the app cannot open them', async () => {
    await blockedByDevice();

    expect(screen.queryByRole('button', { name: 'Open settings' })).toBeNull();
  });

  it('says the device has no microphone', async () => {
    const call = talking();
    call.answer = 'missing';

    await pressMic();

    expect(screen.getByText('No microphone found on this device.')).toBeTruthy();
  });

  it('says the microphone needs a secure address', async () => {
    const call = talking();
    call.answer = 'insecure';

    await pressMic();

    expect(screen.getByText('The microphone only works on a secure (https) address.')).toBeTruthy();
  });

  it('suggests headphones the first time the microphone turns on', async () => {
    talking();

    await pressMic();

    expect(screen.getByText(HEADPHONES)).toBeTruthy();
  });

  it('lets the words go after a few seconds', async () => {
    talking();
    await pressMic();

    await act(() => vi.advanceTimersByTimeAsync(6000));

    expect(screen.queryByText(HEADPHONES)).toBeNull();
  });

  it('lets the words go when the person presses elsewhere', async () => {
    const call = talking();
    call.answer = 'refused';
    await pressMic();

    act(() => {
      fireEvent.pointerDown(document.body);
    });

    expect(screen.queryByText(BLOCKED)).toBeNull();
  });

  it('says a refusal again when the button is pressed over the words', async () => {
    const call = talking();
    call.answer = 'refused';
    await pressMic();

    await pressMic();

    expect(screen.getByText(BLOCKED)).toBeTruthy();
  });

  it('suggests headphones once in the room', async () => {
    talking();
    await pressMic();
    await act(() => vi.advanceTimersByTimeAsync(6000));
    await pressMic();

    await pressMic();

    expect(screen.queryByText(HEADPHONES)).toBeNull();
  });

  it('says the same refusal again on a second try', async () => {
    const call = talking();
    call.answer = 'refused';
    await pressMic();
    await act(() => vi.advanceTimersByTimeAsync(6000));

    await pressMic();

    expect(screen.getByText(BLOCKED)).toBeTruthy();
  });

  it('suggests no headphones where the device needs none', async () => {
    talking({ headphones: false });

    await pressMic();

    expect(screen.queryByText(HEADPHONES)).toBeNull();
  });
});
