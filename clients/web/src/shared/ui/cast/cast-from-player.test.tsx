// @vitest-environment jsdom

import { DeviceId } from '@kromatv/client';
import { ItemId } from '@kromatv/client/media';
import { startedSession } from '@kromatv/core/test';
import type { RoomSession } from '@kromatv/core';
import { type Cast, type CastFailure, I18nProvider } from '@kromatv/ui';
import { cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { castSession } from '#web/shared/lib/cast/cast.fixture';
import { useCastFromPlayer } from './cast-from-player.hook';

const hold = vi.hoisted((): { cast: Cast | null } => ({ cast: null }));
const choose = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());

vi.mock('@kromatv/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui')>()),
  useCast: () => {
    if (!hold.cast) {
      throw new Error('the test gave no cast session');
    }
    return hold.cast;
  },
}));
vi.mock('@kromatv/ui/kit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui/kit')>()),
  toast,
}));
vi.mock('./choose-screen', () => ({ chooseScreen: choose }));

const ITEM = ItemId.parse('it1');
const SALON = DeviceId.parse('googlecast.salon');

function wrapper({ children }: Readonly<{ children: ReactNode }>) {
  return <I18nProvider locale="en">{children}</I18nProvider>;
}

function press(failure: CastFailure | null, session: RoomSession | null = null) {
  const playOn = vi.fn(async () => failure);
  hold.cast = castSession({ playOn });
  const onClose = vi.fn();
  const { result } = renderHook(
    () => useCastFromPlayer(ITEM, { session, positionMs: () => 42_000, onClose }),
    { wrapper },
  );
  return { run: result.current, playOn, onClose };
}

beforeEach(() => {
  choose.mockReset();
  toast.mockReset();
});
afterEach(cleanup);

describe('the player cast press', () => {
  it('plays from where the player is on the chosen screen, then closes the player', async () => {
    choose.mockResolvedValue(SALON);
    const { run, playOn, onClose } = press(null);

    await run();

    expect(playOn).toHaveBeenCalledWith(SALON, ITEM, { positionMs: 42_000 });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it('takes the room along to a television with KROMA', async () => {
    choose.mockResolvedValue(DeviceId.parse('tv-salon-01'));
    const { session } = startedSession();
    const { run, playOn, onClose } = press(null, session);

    await run();

    const from = { positionMs: 42_000, roomId: 'room-1' };
    expect(playOn).toHaveBeenCalledWith('tv-salon-01', ITEM, from);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('says why and stays open when the screen cannot be reached', async () => {
    choose.mockResolvedValue(SALON);
    const { run, onClose } = press('cast.failed');

    await run();

    expect(toast).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('stays open without a word when the person closed the Google Cast chooser', async () => {
    choose.mockResolvedValue(SALON);
    const { run, onClose } = press('cast.notChosen');

    await run();

    expect(toast).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('offers AirPlay from the player among the screens it asks about', async () => {
    choose.mockResolvedValue(undefined);
    const session = castSession({});
    hold.cast = session;
    const airPlay = { active: true, show: vi.fn() };
    const { result } = renderHook(
      () =>
        useCastFromPlayer(ITEM, {
          session: null,
          positionMs: () => 0,
          onClose: vi.fn(),
          airPlay,
        }),
      { wrapper },
    );

    await result.current();

    expect(choose).toHaveBeenCalledWith(session.receivers, airPlay);
  });

  it('plays nowhere when no screen was picked', async () => {
    choose.mockResolvedValue(undefined);
    const { run, playOn } = press(null);

    await run();

    expect(playOn).not.toHaveBeenCalled();
  });
});
