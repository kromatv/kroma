// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useStuck } from '#web/features/catalog/browse/use-stuck.hook';

const DOCK = 44;

afterEach(() => {
  document.body.replaceChildren();
});

function barAt(y: number) {
  const bar = document.createElement('div');
  bar.style.top = `${DOCK}px`;
  bar.getBoundingClientRect = () => DOMRect.fromRect({ y, height: 60 });
  document.body.append(bar);
  return { current: bar };
}

describe('useStuck', () => {
  it.each([
    ['still under its dock', DOCK + 2, false],
    ['a rounded pixel from its dock', DOCK + 1, true],
    ['docked', DOCK, true],
  ])('tells whether a bar is docked when it is %s', (_, y, docked) => {
    const bar = barAt(y);

    const { result } = renderHook(() => useStuck(bar));

    expect(result.current).toBe(docked);
  });

  it('has nothing docked before the bar is drawn', () => {
    const bar = { current: null };

    const { result } = renderHook(() => useStuck(bar));

    expect(result.current).toBe(false);
  });
});
