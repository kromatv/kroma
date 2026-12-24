// @vitest-environment jsdom

import type { Room } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { heldRoom, startedSession } from '@kromatv/core/test';
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  NO_ROOMS,
  onTitlePage,
  PEOPLE,
  press,
  startedRoom,
  stubServer,
} from '#app/features/together/start-flow.fixture';
import { STAGED_MEMBERS, VIEWER } from '#app/features/together/room/room-chrome.fixture';
import type { RoomButtonLook } from '#app/features/together/room/room-button-look';
import type { RoomStartOffer } from '#app/features/together/room/room-panel-state';
import { RoomStage } from '#app/features/together/room/room-stage.component';
import { RoomStartButton } from '#app/features/together/room/room-start-button.component';
import { film } from '#app/shared/catalog/film.fixture';

const DUNE = film('m1', 'Dune', { durationMs: 9_000_000 });

const SERVER = {
  'GET /together/rooms': NO_ROOMS,
  'GET /together/people': () => Response.json(PEOPLE),
  'POST /together/rooms': startedRoom('m1'),
};

const running: RoomSession[] = [];

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

function offered(): RoomStartOffer & { onStarted: ReturnType<typeof vi.fn<(room: Room) => void>> } {
  return { item: DUNE, at: () => 754_321.4, onStarted: vi.fn<(room: Room) => void>() };
}

function player({
  session = null,
  offer,
  look,
}: {
  session?: RoomSession | null;
  offer?: RoomStartOffer;
  look?: RoomButtonLook;
}) {
  onTitlePage(
    <RoomStage session={session} offer={offer} viewer={VIEWER} kids={false} title="Dune">
      <RoomStartButton look={look} />
    </RoomStage>,
  );
}

const button = () => screen.findByRole('button', { name: 'Watch together' });

const tap = (control: HTMLElement) =>
  act(() => {
    press(control);
  });

async function opened(offer: RoomStartOffer) {
  player({ offer });
  tap(await button());
}

describe("a player's Watch together button", () => {
  it('shows in a player outside a room', async () => {
    stubServer(SERVER);

    player({ offer: offered() });

    expect(await button()).toBeTruthy();
  });

  it('is drawn as the bar it stands in asks', async () => {
    stubServer(SERVER);

    player({ offer: offered(), look: { variant: 'ghost', diameter: 40 } });

    const { backgroundColor, width } = getComputedStyle(await button());
    expect([backgroundColor, width]).toEqual(['rgba(0, 0, 0, 0)', '40px']);
  });

  it('opens the panel on the people who may watch, titled with what plays', async () => {
    stubServer(SERVER);

    await opened(offered());

    expect(await screen.findByRole('checkbox', { name: 'Ana' })).toBeTruthy();
    expect(screen.getByText('Dune')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it("starts the room from the player's moment with the people picked, and takes the player in", async () => {
    const posted = stubServer(SERVER);
    const offer = offered();
    await opened(offer);
    tap(await screen.findByRole('checkbox', { name: 'Ana' }));

    tap(screen.getByRole('button', { name: 'Start' }));

    await waitFor(() => expect(offer.onStarted).toHaveBeenCalled());
    expect(posted()).toEqual([{ itemId: 'm1', invite: ['u-ana'], positionMs: 754_321 }]);
    expect(offer.onStarted.mock.calls[0]?.[0]).toMatchObject({ id: 'room-1', itemId: 'm1' });
  });

  it('says it could not start, and keeps the panel open', async () => {
    stubServer({ ...SERVER, 'POST /together/rooms': () => new Response(null, { status: 500 }) });
    const offer = offered();
    await opened(offer);

    tap(await screen.findByRole('button', { name: 'Start' }));

    expect(await screen.findByText("Couldn't start watching together. Try again.")).toBeTruthy();
    expect(offer.onStarted).not.toHaveBeenCalled();
  });

  it('closes the panel on Close', async () => {
    stubServer(SERVER);
    await opened(offered());
    await screen.findByRole('checkbox', { name: 'Ana' });

    tap(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByRole('checkbox', { name: 'Ana' })).toBeNull();
  });

  it('shows nothing on a server that holds no rooms', async () => {
    const posted = stubServer({ 'GET /together/people': () => Response.json(PEOPLE) });

    player({ offer: offered() });

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Watch together' })).toBeNull(),
    );
    expect(posted()).toEqual([]);
  });

  it('shows nothing where the player offers none', () => {
    stubServer(SERVER);

    player({});

    expect(screen.queryByRole('button', { name: 'Watch together' })).toBeNull();
  });

  it('shows nothing while the person watches in a room', () => {
    stubServer(SERVER);
    const started = startedSession(heldRoom({ members: STAGED_MEMBERS }));
    running.push(started.session);

    player({ session: started.session, offer: offered() });

    expect(screen.queryByRole('button', { name: 'Watch together' })).toBeNull();
  });
});
