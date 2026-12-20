import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AvplaySeeks } from './avplay-seeks';

interface Asked {
  ms: number;
  took: () => void;
  refused: () => void;
}

function setup(onAsk: () => void = () => {}) {
  const asked: Asked[] = [];
  const api = {
    seekTo: (ms: number, took?: () => void, refused?: (e: unknown) => void) => {
      onAsk();
      asked.push({
        ms,
        took: () => took?.(),
        refused: () => refused?.(new Error('PLAYER_ERROR_INVALID_OPERATION')),
      });
    },
  };
  const outcome = { landed: vi.fn(), missed: vi.fn() };
  const seeks = new AvplaySeeks(api, outcome);
  const at = (i: number): Asked => {
    const seek = asked[i];
    if (!seek) {
      throw new Error(`no seek ${i}`);
    }
    return seek;
  };
  return { asked, at, outcome, seeks };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('AvplaySeeks', () => {
  it('asks AVPlay for the second in milliseconds, never below zero', () => {
    const { asked, at, seeks } = setup();

    seeks.seek(12.3456);
    at(0).took();
    seeks.seek(-4);

    expect(asked.map((s) => s.ms)).toEqual([12346, 0]);
  });

  it('says the seek landed when AVPlay takes it', () => {
    const { at, outcome, seeks } = setup();

    seeks.seek(40);
    at(0).took();

    expect(outcome.landed).toHaveBeenCalledOnce();
    expect(outcome.missed).not.toHaveBeenCalled();
  });

  it('lets the eight seconds run out on an answered seek without reopening', () => {
    const { at, outcome, seeks } = setup();

    seeks.seek(40);
    at(0).took();
    vi.advanceTimersByTime(8000);

    expect(outcome.missed).not.toHaveBeenCalled();
  });

  it('takes one answer per seek, even when AVPlay calls back twice', () => {
    const { asked, at, outcome, seeks } = setup();

    seeks.seek(10);
    seeks.seek(20);
    at(0).took();
    at(0).refused();
    seeks.seek(30);

    expect(outcome.missed).not.toHaveBeenCalled();
    expect(asked.map((s) => s.ms)).toEqual([10000, 20000]);
  });

  it('holds a seek asked while one is in flight, and sends only the newest', () => {
    const { asked, at, seeks } = setup();

    seeks.seek(10);
    seeks.seek(20);
    seeks.seek(30);
    const whileInFlight = asked.length;
    at(0).took();

    expect(whileInFlight).toBe(1);
    expect(asked.map((s) => s.ms)).toEqual([10000, 30000]);
  });

  it('reopens at the target when AVPlay refuses the seek', () => {
    const { at, outcome, seeks } = setup();

    seeks.seek(70);
    at(0).refused();

    expect(outcome.missed).toHaveBeenCalledWith(70);
  });

  it('reopens at the target when AVPlay throws instead of answering', () => {
    const { outcome, seeks } = setup(() => {
      throw new Error('InvalidStateError');
    });

    seeks.seek(70);

    expect(outcome.missed).toHaveBeenCalledWith(70);
  });

  it('reopens at the target when AVPlay has not answered in eight seconds, and seeks again after that', () => {
    const { asked, outcome, seeks } = setup();

    seeks.seek(70);
    vi.advanceTimersByTime(7999);
    const before = outcome.missed.mock.calls.length;
    vi.advanceTimersByTime(1);
    seeks.seek(90);

    expect(before).toBe(0);
    expect(outcome.missed).toHaveBeenCalledWith(70);
    expect(asked.map((s) => s.ms)).toEqual([70000, 90000]);
  });

  it('sends the newer seek rather than reopening for a refused one it replaced', () => {
    const { asked, at, outcome, seeks } = setup();

    seeks.seek(10);
    seeks.seek(20);
    at(0).refused();

    expect(outcome.missed).not.toHaveBeenCalled();
    expect(asked.map((s) => s.ms)).toEqual([10000, 20000]);
  });

  it('keeps the clock off the reports AVPlay sends before it answers a seek', () => {
    const { at, seeks } = setup();

    const before = seeks.reported(7.5);
    seeks.seek(17);
    const inFlight = seeks.reported(8);
    at(0).took();
    const landed = seeks.reported(17);

    expect([before, inFlight, landed]).toEqual([true, false, true]);
  });

  it('keeps the clock off a seek being checked until the check passes', () => {
    const { at, seeks } = setup();

    seeks.reported(30);
    seeks.seek(40);
    at(0).took();
    const stale = seeks.reported(30.5);
    const reached = seeks.reported(40);

    expect([stale, reached]).toEqual([false, true]);
  });

  it('does not take what the film played while AVPlay was slow to answer for a jump', () => {
    const { at, outcome, seeks } = setup();

    seeks.reported(7.5);
    seeks.seek(17);
    seeks.reported(8);
    seeks.reported(8.5);
    seeks.reported(9);
    at(0).took();
    seeks.reported(9.5);
    seeks.reported(10);
    seeks.reported(10.5);

    expect(outcome.missed).toHaveBeenCalledWith(17);
  });

  it('reopens at the target when AVPlay took the seek and its clock stayed put', () => {
    const { at, outcome, seeks } = setup();

    seeks.reported(30);
    seeks.seek(40);
    at(0).took();
    seeks.reported(30.5);
    seeks.reported(31);
    const afterTwo = outcome.missed.mock.calls.length;
    seeks.reported(31.5);

    expect(afterTwo).toBe(0);
    expect(outcome.missed).toHaveBeenCalledWith(40);
  });

  it('trusts a clock that came within two seconds of the target', () => {
    const { at, outcome, seeks } = setup();

    seeks.reported(38.5);
    seeks.seek(40.5);
    at(0).took();
    seeks.reported(38.5);
    seeks.reported(38.5);
    seeks.reported(38.5);

    expect(outcome.missed).not.toHaveBeenCalled();
  });

  it('trusts a clock that jumped, wherever the keyframe put it', () => {
    const { at, outcome, seeks } = setup();

    seeks.reported(30);
    seeks.seek(40);
    at(0).took();
    seeks.reported(33);
    seeks.reported(33.5);
    seeks.reported(34);

    expect(outcome.missed).not.toHaveBeenCalled();
  });

  it('stops watching a seek once the viewer asks for another', () => {
    const { asked, at, outcome, seeks } = setup();

    seeks.reported(30);
    seeks.seek(40);
    at(0).took();
    seeks.seek(20);
    seeks.reported(30.5);
    seeks.reported(31);
    seeks.reported(31.5);

    expect(outcome.missed).not.toHaveBeenCalled();
    expect(asked).toHaveLength(2);
  });

  it('ignores the answer to a seek asked before the source was reopened', () => {
    const { asked, at, outcome, seeks } = setup();

    seeks.seek(40);
    seeks.reset();
    at(0).refused();
    at(0).took();
    vi.advanceTimersByTime(8000);
    seeks.seek(50);

    expect(outcome.missed).not.toHaveBeenCalled();
    expect(outcome.landed).not.toHaveBeenCalled();
    expect(asked.map((s) => s.ms)).toEqual([40000, 50000]);
  });
});
