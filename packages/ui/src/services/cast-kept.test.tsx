import { DeviceId } from '@kromatv/client';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { memoryStorage } from '#ui/map-store.fixture';
import { useCastMemory } from './cast-kept.hook';

const TV = { receiverId: DeviceId.parse('tv-salon-01'), itemId: null };

describe('useCastMemory', () => {
  it('keeps the TV of one account apart from the TV of another', () => {
    memoryStorage();
    const mine = renderHook(() => useCastMemory('u1')).result.current;
    const theirs = renderHook(() => useCastMemory('u2')).result.current;

    mine.write(TV);

    expect(mine.read()).toEqual(TV);
    expect(theirs.read()).toBeNull();
  });

  it('keeps nothing while nobody is signed in', () => {
    const held = memoryStorage();
    const nobody = renderHook(() => useCastMemory(null)).result.current;

    nobody.write(TV);

    expect(held.size).toBe(0);
    expect(nobody.read()).toBeNull();
  });
});
