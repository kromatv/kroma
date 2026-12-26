// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeChip } from './chip.fixture';
import { FILM } from './film.fixture';
import { openPlayer } from './player';

interface Screen {
  chip?: ReturnType<typeof fakeChip> | null;
  /** Milliseconds that a picture takes at each size it is tried at. */
  takes?: readonly number[];
}

function screen({ chip = fakeChip(), takes = [1] }: Screen = {}) {
  const host = document.createElement('div');
  const heard = { isReady: vi.fn(), isOver: vi.fn(), isLost: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(chip?.gl ?? null);
  vi.spyOn(HTMLCanvasElement.prototype, 'clientWidth', 'get').mockReturnValue(3840);
  vi.spyOn(HTMLCanvasElement.prototype, 'clientHeight', 'get').mockReturnValue(2160);
  const clock = vi.spyOn(performance, 'now');
  for (const took of takes) {
    clock.mockReturnValueOnce(0).mockReturnValueOnce(took);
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
  it('is ready with its first frame, no larger than a full HD screen', () => {
    const { heard, canvas } = screen();

    expect(heard.isReady).toHaveBeenCalledOnce();
    expect([canvas?.width, canvas?.height]).toEqual([1920, 1080]);
  });

  it('draws a smaller picture on a device that cannot keep up', () => {
    const { heard, canvas } = screen({ takes: [40, 20, 8] });

    expect(canvas?.width).toBe(960);
    expect(heard.isLost).not.toHaveBeenCalled();
  });

  it('takes the smallest picture when a few frames are missed even there', () => {
    const { heard, canvas } = screen({ takes: [90, 60, 40, 30] });

    expect(canvas?.width).toBe(720);
    expect(heard.isReady).toHaveBeenCalledOnce();
  });

  it('tries the smallest picture again before it gives up, since a start is a busy moment', () => {
    const { heard, canvas } = screen({ takes: [900, 700, 500, 300, 40] });

    expect(canvas?.width).toBe(720);
    expect(heard.isReady).toHaveBeenCalledOnce();
  });

  it.each([
    ['has no chip', { chip: null }],
    ['refuses the film', { chip: fakeChip({ linked: false }) }],
    ['is far too slow for it', { takes: [900, 700, 500, 300, 300] }],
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
