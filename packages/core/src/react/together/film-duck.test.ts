// @vitest-environment jsdom

import { UserId } from '@kromatv/client/accounts';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { HeardCall } from './room-call-now';
import { FakeCall } from './room-call.fixture';
import { DUCKED, useFilmDuck } from './film-duck.hook';

const MAX = UserId.parse('u-max');
const ANA = UserId.parse('u-ana');

function ducking(call: HeardCall | null) {
  const onGain = vi.fn<(gain: number) => void>();
  const hook = renderHook(({ heard }) => useFilmDuck(heard, MAX, onGain), {
    initialProps: { heard: call },
  });
  return { onGain, hook };
}

describe('useFilmDuck', () => {
  it('plays the film at full volume while nobody talks', () => {
    const { onGain } = ducking(new FakeCall());

    expect(onGain).toHaveBeenLastCalledWith(1);
  });

  it('lowers the film while someone else talks', () => {
    const call = new FakeCall();
    const { onGain } = ducking(call);

    call.hear(ANA);

    expect(onGain).toHaveBeenLastCalledWith(DUCKED);
  });

  it('keeps the film loud while only the viewer talks', () => {
    const call = new FakeCall();
    const { onGain } = ducking(call);

    call.hear(MAX);

    expect(onGain).toHaveBeenLastCalledWith(1);
  });

  it('keeps the film loud on a device that plays no voices', () => {
    const call = new FakeCall();
    const { onGain } = ducking(call);

    call.close();
    call.hear(ANA);

    expect(onGain).toHaveBeenLastCalledWith(1);
  });

  it('brings the film back once the others stop', () => {
    const call = new FakeCall();
    const { onGain } = ducking(call);

    call.hear(ANA, MAX);
    call.hear(MAX);

    expect(onGain.mock.calls.map(([gain]) => gain)).toEqual([1, DUCKED, 1]);
  });

  it('brings the film back and stops hearing when the call goes', () => {
    const call = new FakeCall();
    const { onGain, hook } = ducking(call);
    call.hear(ANA);

    hook.rerender({ heard: null });
    call.hear(ANA);

    expect(onGain.mock.calls.map(([gain]) => gain)).toEqual([1, DUCKED, 1]);
  });

  it('says nothing without a call', () => {
    const { onGain } = ducking(null);

    expect(onGain).not.toHaveBeenCalled();
  });
});
