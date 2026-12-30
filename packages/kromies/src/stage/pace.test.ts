import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type GiveUp, play, type Sight } from './pace';

const SCREEN = 1000 / 60;

let frames: Map<number, (now: number) => void>;
let now: number;

/** Lets the screen show so many frames, on a phone that answers at the end of each. */
async function screen(count: number, every = SCREEN): Promise<void> {
  if (count === 0) {
    return;
  }
  now += every;
  const due = [...frames.values()];
  frames.clear();
  due.forEach((next) => next(now));
  await Promise.resolve();
  return screen(count - 1, every);
}

/** A phone that says when it is done only once it is asked to. */
function phone() {
  const waiting: ((sight: Sight) => void)[] = [];
  const show = {
    draw: vi.fn((_seconds: number) => undefined),
    drawn: vi.fn(() => new Promise<Sight>((done) => waiting.push(done))),
    giveUp: vi.fn<GiveUp>(),
  };
  const catchesUp = async () => {
    waiting.at(-1)?.('open');
    await Promise.resolve();
    await Promise.resolve();
  };
  return { ...show, show, catchesUp };
}

beforeEach(() => {
  [frames, now] = [new Map(), 5000];
  let asked = 0;
  vi.stubGlobal('requestAnimationFrame', (next: (now: number) => void) => {
    asked += 1;
    frames.set(asked, next);
    return asked;
  });
  vi.stubGlobal('cancelAnimationFrame', (frame: number) => frames.delete(frame));
});

describe('play', () => {
  it('draws with every frame of the screen, and says how long it was since the last', async () => {
    const { show, draw } = phone();
    play(show);

    await screen(3);

    expect(draw.mock.calls.map(([seconds]) => Math.round(1000 * seconds))).toEqual([100, 17, 17]);
  });

  it('draws no more than 60 in a second on a faster screen', async () => {
    const { show, draw } = phone();
    play({ ...show, drawn: () => Promise.resolve('open') });

    await screen(120, 1000 / 120);

    expect(draw).toHaveBeenCalledTimes(60);
  });

  it('draws every frame of a screen that shows one each 12 milliseconds', async () => {
    const { show, draw } = phone();
    play(show);

    await screen(10, 12);

    expect(draw).toHaveBeenCalledTimes(10);
  });

  it('goes on at the same pace with a phone that keeps up, and asks it now and then', async () => {
    const { show, draw, drawn, giveUp, catchesUp } = phone();
    play(show);

    await screen(10);
    await catchesUp();
    await screen(290);

    expect(draw).toHaveBeenCalledTimes(145);
    expect(drawn).toHaveBeenCalledTimes(2);
    expect(giveUp).not.toHaveBeenCalled();
  });

  it('leaves no more than 15 frames waiting', async () => {
    const { show, draw } = phone();
    play(show);

    await screen(600);

    expect(draw).toHaveBeenCalledTimes(1 + 15);
  });

  it('draws half as many once the phone fell behind, and asks it again at once', async () => {
    const { show, draw, drawn, giveUp, catchesUp } = phone();
    play(show);
    await screen(600);
    draw.mockClear();

    await catchesUp();
    await screen(10);

    expect(draw).toHaveBeenCalledTimes(5);
    expect(drawn).toHaveBeenCalledTimes(2);
    expect(giveUp).not.toHaveBeenCalled();
  });

  it('gives up on a phone that falls behind at half the pace too', async () => {
    const { show, giveUp, catchesUp } = phone();
    play(show);

    await screen(600);
    await catchesUp();
    await screen(600);
    await catchesUp();

    expect(giveUp.mock.calls).toEqual([['slow']]);
  });

  it('gives up when the view is gone, and draws nothing more', async () => {
    const { show, draw, giveUp } = phone();
    play({ ...show, drawn: () => Promise.resolve('gone') });

    await screen(5);

    expect(giveUp.mock.calls).toEqual([['gone']]);
    expect(draw).toHaveBeenCalledOnce();
  });

  it('gives up at a frame that cannot be drawn, says why, and draws nothing more', async () => {
    const lost = new Error('no context');
    const { show, draw, giveUp } = phone();
    play(show);
    await screen(2);
    draw.mockImplementation(() => {
      throw lost;
    });

    await screen(5);

    expect(draw).toHaveBeenCalledTimes(3);
    expect(giveUp.mock.calls).toEqual([['broken', lost]]);
  });

  it('draws nothing more once it is told to stop', async () => {
    const { show, draw } = phone();
    const stop = play(show);
    await screen(2);

    stop();
    await screen(5);

    expect(draw).toHaveBeenCalledTimes(2);
  });
});
