// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeChip } from './chip.fixture';
import { FILM } from './film.fixture';
import { openPlayer } from './player';

interface Screen {
  size?: readonly [wide: number, tall: number];
  chip?: ReturnType<typeof fakeChip> | null;
  /** Milliseconds that a picture takes at each size it is tried at. */
  takes?: readonly number[];
}

const STRONG: Required<Pick<Screen, 'size' | 'takes'>> = { size: [3840, 2160], takes: [1] };

function screen(given: Screen = {}) {
  const { size, chip, takes } = { ...STRONG, chip: fakeChip(), ...given };
  const host = document.createElement('div');
  const heard = { isReady: vi.fn(), isOver: vi.fn(), isLost: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(chip?.gl ?? null);
  vi.spyOn(HTMLCanvasElement.prototype, 'clientWidth', 'get').mockReturnValue(size[0]);
  vi.spyOn(HTMLCanvasElement.prototype, 'clientHeight', 'get').mockReturnValue(size[1]);
  const clock = vi.spyOn(performance, 'now');
  for (const took of takes) {
    for (const ms of [2 * took, took]) {
      clock.mockReturnValueOnce(0).mockReturnValueOnce(ms);
    }
  }
  const player = openPlayer(host, FILM, heard);
  clock.mockRestore();
  return { player, heard, host, canvas: host.querySelector('canvas') };
}

const frames = (ms: number) => vi.advanceTimersByTime(ms);

beforeEach(() => {
  vi.useFakeTimers();
});

describe('the player of a film', () => {
  it('is ready with its first frame, at the size of the screen', () => {
    const { heard, canvas } = screen();

    expect(heard.isReady).toHaveBeenCalledOnce();
    expect([canvas?.width, canvas?.height]).toEqual([3840, 2160]);
  });

  it('draws a smaller picture on a device that cannot keep up', () => {
    const { heard, canvas } = screen({ takes: [40, 20, 8] });

    expect(canvas?.width).toBe(1920);
    expect(heard.isLost).not.toHaveBeenCalled();
  });

  it('is no larger than a 4K screen on a screen that is', () => {
    const { canvas } = screen({ size: [7680, 4320] });

    expect(canvas?.width).toBe(3840);
  });

  it('goes down to two hundred thousand dots on a dense screen', () => {
    vi.stubGlobal('devicePixelRatio', 2);

    const { canvas } = screen({ size: [1000, 800], takes: [90, 80, 70, 60, 40] });

    expect(canvas?.width).toBe(500);
  });

  it('goes down to three eighths of a small screen, though that has fewer', () => {
    const { canvas } = screen({ size: [960, 540], takes: [90, 80, 70, 60] });

    expect(canvas?.width).toBe(360);
  });

  it('takes the smallest picture when a few frames are missed even there', () => {
    const { heard, canvas } = screen({ takes: [90, 80, 70, 60, 40, 30] });

    expect(canvas?.width).toBe(720);
    expect(heard.isReady).toHaveBeenCalledOnce();
  });

  it('tries the smallest picture again before it gives up, since a start is a busy moment', () => {
    const { heard, canvas } = screen({ takes: [900, 800, 700, 500, 400, 300, 40] });

    expect(canvas?.width).toBe(720);
    expect(heard.isReady).toHaveBeenCalledOnce();
  });

  it.each([
    ['has no chip', { chip: null }],
    ['refuses the film', { chip: fakeChip({ linked: false }) }],
    ['is far too slow for it', { takes: [900, 800, 700, 500, 400, 300, 300] }],
  ])('gives up on a device that %s', (_, device: Screen) => {
    const { heard, player } = screen(device);

    player.play(performance.now());
    player.letEnd();
    frames(9000);

    expect(heard.isLost).toHaveBeenCalledOnce();
    expect(heard.isReady).not.toHaveBeenCalled();
    expect(heard.isOver).not.toHaveBeenCalled();
  });

  it('waits at its rest, and is over once it may end', () => {
    const { heard, player } = screen();

    player.play(performance.now());
    frames(20_000);
    const waited = heard.isOver.mock.calls.length;
    player.letEnd();
    frames(3000);

    expect(waited).toBe(0);
    expect(heard.isOver).toHaveBeenCalledOnce();
  });

  it('goes on from another second when it is told a new beginning', () => {
    const { heard, player } = screen();
    player.letEnd();

    player.play(performance.now());
    frames(500);
    player.play(performance.now() - 3900);
    frames(700);

    expect(heard.isOver).toHaveBeenCalledOnce();
  });

  it('says so when the chip is taken from it', () => {
    const { heard, player, canvas } = screen();
    player.play(performance.now());

    canvas?.dispatchEvent(new Event('webglcontextlost'));
    frames(20_000);

    expect(heard.isLost).toHaveBeenCalledOnce();
    expect(heard.isOver).not.toHaveBeenCalled();
  });

  it('leaves nothing behind when it closes', () => {
    const chip = fakeChip();
    const { heard, player, host, canvas } = screen({ chip });
    player.letEnd();
    player.play(performance.now());

    player.close();
    canvas?.dispatchEvent(new Event('webglcontextlost'));
    frames(9000);

    expect(host.childElementCount).toBe(0);
    expect(chip.told('loseContext')).toHaveLength(1);
    expect(heard.isOver).not.toHaveBeenCalled();
    expect(heard.isLost).not.toHaveBeenCalled();
  });
});
