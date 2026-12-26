import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { FILM } from './film.fixture';
import { packFilm } from './pack';
import type { GlFilmViewProps } from './view-props';

interface Device {
  films: object | null;
  view: Mock<(props: Readonly<Record<string, unknown>>) => null>;
}

const device = vi.hoisted((): Device => ({ films: null, view: vi.fn(() => null) }));

vi.mock('expo', () => ({
  requireOptionalNativeModule: () => device.films,
  requireNativeView: () => device.view,
}));

async function open(kept: number | null, lost = 0) {
  const films = {
    keep: vi.fn(() => kept ?? 0),
    drop: vi.fn(),
    lostStarts: () => lost,
    setLostStarts: vi.fn(),
  };
  device.films = kept === null ? null : films;
  vi.resetModules();
  const { GlFilmView } = await import('./gl-film-view.component');
  const told = { onReady: vi.fn(), onEnd: vi.fn(), onFail: vi.fn() };
  const view = (props: Partial<GlFilmViewProps>) => (
    <GlFilmView film={FILM} begun={null} mayEnd={false} {...told} {...props} />
  );
  const { rerender, unmount } = render(view({}));
  return { films, told, unmount, show: (props: Partial<GlFilmViewProps>) => rerender(view(props)) };
}

beforeEach(() => {
  device.view.mockClear();
});

describe('a film on a device', () => {
  it('is handed over packed, and drawn by the number the device gives it', async () => {
    const { films, told } = await open(7);

    const props = device.view.mock.lastCall?.[0];
    expect(films.keep).toHaveBeenCalledWith(packFilm(FILM));
    expect(props).toMatchObject({ film: 7, begun: 0, mayEnd: false, onEnd: told.onEnd });
  });

  it('is told when it began and that it may end', async () => {
    const { show } = await open(7);

    show({ begun: 99_000, mayEnd: true });

    expect(device.view.mock.lastCall?.[0]).toMatchObject({ begun: 99_000, mayEnd: true });
  });

  it('is dropped when it goes', async () => {
    const { films, unmount } = await open(7);

    unmount();

    expect(films.drop).toHaveBeenCalledWith(7);
  });

  it('counts the start as lost before anything reaches the chip, until it is gone', async () => {
    vi.useFakeTimers();
    const { films, unmount } = await open(7);
    const [counted] = films.setLostStarts.mock.invocationCallOrder;
    const [handedOver] = films.keep.mock.invocationCallOrder;

    unmount();
    vi.advanceTimersByTime(2000);

    expect(counted).toBeLessThan(handedOver ?? 0);
    expect(films.setLostStarts.mock.calls).toEqual([[1], [0]]);
  });

  it('is left out of a device that it ended the app of twice, which stays so', async () => {
    const { films, told, unmount } = await open(7, 2);

    unmount();

    expect(told.onFail).toHaveBeenCalledOnce();
    expect(films.keep).not.toHaveBeenCalled();
    expect(films.setLostStarts).not.toHaveBeenCalled();
  });

  it.each([
    ['cannot read it', 0],
    ['has no player for it', null],
  ])('fails at once on a device that %s', async (_, kept) => {
    const { told } = await open(kept);

    expect(told.onFail).toHaveBeenCalledOnce();
    expect(device.view).not.toHaveBeenCalled();
  });
});
