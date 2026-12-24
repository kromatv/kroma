// @vitest-environment jsdom

import type { RoomSession } from '@kromatv/core';
import { FakeCall, heldRoom, startedSession } from '@kromatv/core/test';
import { declared, windowWidth } from '@kromatv/ui/testing';
import { act, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoomButtonLook } from '#app/features/together/room/room-button-look';
import { RoomBar } from '#app/features/together/room/room-bar.component';
import { drawn, member, press, VIEWER } from '#app/features/together/room/room-chrome.fixture';
import { RoomStage } from '#app/features/together/room/room-stage.component';

const PEOPLE = '1 person watching';

const running: RoomSession[] = [];

const NoFace = () => null;

interface Bar {
  look?: RoomButtonLook;
  headphones?: boolean;
}

function watching(width: number, bar: Bar = { headphones: true }) {
  windowWidth(width);
  const { session } = startedSession(heldRoom({ members: [member('u-max', 'Max')] }));
  running.push(session);
  const call = new FakeCall();
  drawn(
    <RoomStage session={session} call={call} viewer={VIEWER} kids={false} title="Dune">
      <div data-testid="bar">
        <RoomBar session={session} kids={false} {...bar} />
      </div>
    </RoomStage>,
    { FacePicture: NoFace },
  );
  return call;
}

const labels = (root: Element) =>
  [...root.querySelectorAll('[role="button"], button')].map((one) =>
    one.getAttribute('aria-label'),
  );

const inBar = () => labels(screen.getByTestId('bar'));

const fills = () =>
  within(screen.getByTestId('bar'))
    .getAllByRole('button')
    .map((button) => getComputedStyle(button).backgroundColor);

const frosted = () =>
  within(screen.getByTestId('bar'))
    .getAllByRole('button')
    .filter((button) => /blur/.test(declared(button, 'backdropFilter') ?? '')).length;

const tap = (name: string) =>
  act(async () => {
    press(screen.getByRole('button', { name }));
    await Promise.resolve();
  });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('the room buttons in the bar of a wide picture', () => {
  it('are the microphone, the camera, the reactions and the people', () => {
    watching(1024);

    expect(inBar()).toEqual(['Microphone', 'Camera', 'React', PEOPLE]);
  });

  it('stay while the panel is open, which then has neither device', async () => {
    watching(1024);

    await tap(PEOPLE);

    expect(inBar()).toEqual(['Microphone', 'Camera', 'React', PEOPLE]);
    expect(screen.getAllByRole('button', { name: 'Microphone' })).toHaveLength(1);
  });

  it('suggest headphones the first time the microphone turns on', async () => {
    watching(1024);

    await tap('Microphone');

    expect(screen.getByText(/headphones on/)).toBeTruthy();
  });

  it('suggest no headphones in a player that asks for none', async () => {
    watching(1024, {});

    await tap('Microphone');

    expect(screen.queryByText(/headphones on/)).toBeNull();
  });
});

describe('the look of the room buttons', () => {
  it('is a disc each over a picture', () => {
    watching(1024);

    expect(fills()).not.toContain('rgba(0, 0, 0, 0)');
    expect(frosted()).toBe(4);
  });

  it('is bare in a bar whose buttons have none, the people included', () => {
    watching(1024, { look: { variant: 'ghost' } });

    expect(new Set(fills())).toEqual(new Set(['rgba(0, 0, 0, 0)']));
    expect([inBar().length, frosted()]).toEqual([4, 0]);
  });

  it('coats the people alone once the panel is open, as any button that is on', async () => {
    watching(1024, { look: { variant: 'ghost' } });

    await tap(PEOPLE);

    expect([inBar().length, frosted()]).toEqual([4, 1]);
  });
});

describe('the room buttons in the bar of a phone held upright', () => {
  it('are the reactions and the people', () => {
    watching(390);

    expect(inBar()).toEqual(['React', PEOPLE]);
  });

  it('go while the panel is open, which has the microphone and the camera', async () => {
    watching(390);

    await tap(PEOPLE);

    expect(inBar()).toEqual([]);
    expect(screen.getByRole('button', { name: 'Microphone' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Camera' })).toBeTruthy();
  });

  it('come back once the panel is closed', async () => {
    watching(390);
    await tap(PEOPLE);

    await tap('Close');

    expect(inBar()).toEqual(['React', PEOPLE]);
  });

  it('suggest no headphones, from the panel or from the bar', async () => {
    watching(390);
    await tap(PEOPLE);
    await tap('Microphone');
    const inPanel = screen.queryByText(/headphones on/);
    await tap('Close');
    await tap('Microphone');

    await tap('Microphone');

    expect([inPanel, screen.queryByText(/headphones on/)]).toEqual([null, null]);
  });

  it('gain the microphone once the person talked, and keep it once muted', async () => {
    const call = watching(390);
    await tap(PEOPLE);
    await tap('Microphone');
    await tap('Close');
    const talking = inBar();

    await tap('Microphone');

    expect(call.mute).toHaveBeenCalledOnce();
    expect([talking, inBar()]).toEqual([
      ['Microphone', 'React', PEOPLE],
      ['Microphone', 'React', PEOPLE],
    ]);
  });
});
