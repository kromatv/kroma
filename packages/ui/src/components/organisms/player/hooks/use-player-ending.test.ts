// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PlayerSlots } from '../player-slots';
import { usePlayerEnding } from './use-player-ending.hook';

interface Playhead {
  cur: number;
  dur: number;
  playing: boolean;
  endedNonce: number;
}

type Slots = Pick<PlayerSlots, 'credits' | 'postPlay' | 'upNext'>;

const NOTHING = { nextEpisodes: [], recommendations: [] };

const OFFER = { id: 'next', title: 'Next film' };

function mount(start: Playhead) {
  return renderHook(
    (playhead: Playhead) =>
      usePlayerEnding({
        controller: { seekPreview: null, ...playhead },
        slots: { credits: {}, postPlay: { item: OFFER }, upNext: { data: NOTHING } },
        onLeave: vi.fn(),
        onClearOverlay: vi.fn(),
      }),
    { initialProps: start },
  );
}

const RUNNING: Playhead = { cur: 99, dur: 100, playing: true, endedNonce: 0 };
const ENDED: Playhead = { cur: 100, dur: 100, playing: false, endedNonce: 1 };

describe('the end screen', () => {
  it('rises when the film ends with a film to offer', () => {
    const { result, rerender } = mount(RUNNING);

    rerender(ENDED);

    expect(result.current.over).toBe(true);
  });

  it('stays while the film sits at its end', () => {
    const { result, rerender } = mount(RUNNING);
    rerender(ENDED);

    rerender({ ...ENDED, playing: true });

    expect(result.current.over).toBe(true);
  });

  it('falls when the film plays again from before its end', () => {
    const { result, rerender } = mount(RUNNING);
    rerender(ENDED);

    rerender({ ...ENDED, cur: 0, playing: true });

    expect(result.current.over).toBe(false);
  });

  it('rises again when the restarted film ends again', () => {
    const { result, rerender } = mount(RUNNING);
    rerender(ENDED);
    rerender({ ...ENDED, cur: 0, playing: true });

    rerender({ ...ENDED, endedNonce: 2 });

    expect(result.current.over).toBe(true);
  });
});

function ending(slots: Partial<Slots>, onLeave = vi.fn()) {
  return renderHook(
    ({ endedNonce }) =>
      usePlayerEnding({
        controller: { ...ENDED, seekPreview: null, endedNonce },
        slots: { credits: {}, postPlay: { item: null }, upNext: { data: NOTHING }, ...slots },
        onLeave,
        onClearOverlay: vi.fn(),
      }),
    { initialProps: { endedNonce: 0 } },
  );
}

describe('what comes after the film', () => {
  it('plays the film on offer, and nothing without one', () => {
    const onPlay = vi.fn();
    const upNext = { data: NOTHING, onPlay };

    ending({ upNext }).result.current.playOffer();
    ending({ upNext, postPlay: { item: OFFER } }).result.current.playOffer();

    expect(onPlay.mock.calls).toEqual([[OFFER]]);
  });

  it('takes a press on the offer from a host that plays nothing', () => {
    const { result } = ending({ postPlay: { item: OFFER } });

    expect(() => result.current.playOffer()).not.toThrow();
  });

  it('goes home where the host says, or out of the player', () => {
    const onHome = vi.fn();
    const onLeave = vi.fn();

    ending({ postPlay: { item: OFFER, onHome } }, onLeave).result.current.goHome();
    expect([onHome.mock.calls.length, onLeave.mock.calls.length]).toEqual([1, 0]);

    ending({ postPlay: { item: OFFER } }, onLeave).result.current.goHome();
    expect(onLeave).toHaveBeenCalledOnce();
  });

  it('runs on to the next episode as this one ends', () => {
    const onPlay = vi.fn();
    const onLeave = vi.fn();
    const { rerender } = ending({ credits: { onPlay } }, onLeave);

    rerender({ endedNonce: 1 });

    expect(onPlay).toHaveBeenCalledOnce();
    expect(onLeave).not.toHaveBeenCalled();
  });
});
