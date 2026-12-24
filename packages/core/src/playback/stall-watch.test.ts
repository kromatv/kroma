import { describe, expect, it } from 'vitest';
import {
  STALL_POLL_MS,
  type StallSample,
  type StallStep,
  type StallWatch,
  stallWatch,
} from './stall-watch';

function playing(over: Partial<StallSample> = {}): StallSample {
  return {
    currentTime: 100,
    bufferedEnd: 160,
    paused: false,
    ended: false,
    seeking: false,
    readyState: 4,
    ...over,
  };
}

interface Hold {
  from?: number;
  polls: number;
  at?: number;
}

function hold(watch: StallWatch, { from = 0, polls, at = 100 }: Hold) {
  const steps: StallStep[] = [];
  let stalled = false;
  for (let i = 1; i <= polls; i += 1) {
    const verdict = watch.observe(playing({ currentTime: at }), from + i * STALL_POLL_MS);
    stalled = verdict.stalled;
    if (verdict.step) {
      steps.push(verdict.step);
    }
  }
  return { steps, stalled };
}

function stalledWith(bufferedEnd: number): boolean {
  const watch = stallWatch();
  watch.observe(playing({ bufferedEnd }), 0);
  return watch.observe(playing({ bufferedEnd }), 4 * STALL_POLL_MS).stalled;
}

describe('stallWatch', () => {
  it('asks for nothing while the picture is moving', () => {
    const watch = stallWatch();

    const verdicts = [0, 1, 2, 3, 4].map((i) =>
      watch.observe(playing({ currentTime: 100 + i }), i * STALL_POLL_MS),
    );

    expect(verdicts.every((v) => v.step === null && !v.stalled)).toBe(true);
  });

  it('nudges a playhead that has stopped with buffer still ahead of it', () => {
    const watch = stallWatch();
    watch.observe(playing(), 0);

    const { steps, stalled } = hold(watch, { polls: 4 });

    expect(steps).toEqual(['nudge']);
    expect(stalled).toBe(true);
  });

  it('counts a second of buffer as enough to play on, and less than half as too little', () => {
    expect(stalledWith(101)).toBe(true);
    expect(stalledWith(100.4)).toBe(false);
  });

  it('climbs the ladder while the nudges do not take', () => {
    const watch = stallWatch();
    watch.observe(playing(), 0);

    const { steps } = hold(watch, { polls: 20 });

    expect(steps).toEqual(['nudge', 'nudge', 'recover', 'restart']);
  });

  it('stops climbing once the ladder runs out, and stays stalled', () => {
    const watch = stallWatch();
    watch.observe(playing(), 0);
    hold(watch, { polls: 20 });

    const { steps, stalled } = hold(watch, { from: 20 * STALL_POLL_MS, polls: 20 });

    expect(steps).toEqual([]);
    expect(stalled).toBe(true);
  });

  it('does not read the jump a nudge itself makes as a recovery', () => {
    const watch = stallWatch();
    watch.observe(playing(), 0);
    expect(hold(watch, { polls: 4 }).steps).toEqual(['nudge']);

    watch.observe(playing({ currentTime: 100.1 }), 2500);
    const { steps } = hold(watch, { from: 2500, polls: 5, at: 100.1 });

    expect(steps).toEqual(['nudge']);
  });

  it('clears the ladder once the playhead keeps moving', () => {
    const watch = stallWatch();
    watch.observe(playing(), 0);
    hold(watch, { polls: 4 });

    watch.observe(playing({ currentTime: 100.1 }), 2500);
    watch.observe(playing({ currentTime: 100.6 }), 3000);
    const { steps, stalled } = hold(watch, { from: 3000, polls: 5, at: 100.6 });

    expect(steps).toEqual(['nudge']);
    expect(stalled).toBe(true);
  });

  it('leaves a playhead that has genuinely run out to the engine', () => {
    const watch = stallWatch();

    const verdicts = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) =>
      watch.observe(playing({ bufferedEnd: 100.2 }), i * STALL_POLL_MS),
    );

    expect(verdicts.every((v) => v.step === null && !v.stalled)).toBe(true);
  });

  it('is not a stall when nothing is meant to be playing', () => {
    for (const over of [
      { paused: true },
      { ended: true },
      { seeking: true },
      { readyState: 2 },
    ] satisfies Partial<StallSample>[]) {
      const watch = stallWatch();
      watch.observe(playing(), 0);
      hold(watch, { polls: 4 });

      const verdicts = [1, 2, 3, 4, 5, 6, 7, 8].map((i) =>
        watch.observe(playing(over), 2000 + i * STALL_POLL_MS),
      );

      expect(verdicts.every((v) => v.step === null && !v.stalled)).toBe(true);
    }
  });
});
