// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { scrolled } from '#mobile/lib/reanimated.fixture';
import { useScrolledPast } from './scrolled-past.hook';

function drawn(at?: number): boolean[] {
  const seen: boolean[] = [];
  const page = at === undefined ? undefined : scrolled(at).scrollY;
  renderHook(() => seen.push(useScrolledPast(page, 100)));
  return seen;
}

describe('useScrolledPast', () => {
  it('starts from the top, and says it once the page has gone further than asked', () => {
    expect(drawn(101)).toEqual([false, true]);
  });

  it('counts the point itself as not past, and a page that does not scroll neither', () => {
    expect(drawn(100)).toEqual([false]);
    expect(drawn()).toEqual([false]);
  });
});
