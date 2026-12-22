// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useLetterJump } from '#web/features/catalog/browse/use-letter-jump.hook';

const scrollTo = vi.fn();
const onSearch = vi.fn();

beforeEach(() => {
  scrollTo.mockReset();
  vi.stubGlobal('scrollTo', scrollTo);
});

function gridAt(y: number) {
  const page = document.createElement('div');
  const grid = document.createElement('ul');
  grid.dataset.tilePitch = '300';
  grid.dataset.tileColumns = '4';
  grid.getBoundingClientRect = () => DOMRect.fromRect({ y, height: 600 });
  page.append(grid);
  return { current: page };
}

function jumpTo(letter: string, gridTop: number) {
  const jump = {
    sort: 'title' as const,
    marks: [{ letter: 'A', index: 0 }],
    grid: gridAt(gridTop),
    bar: { current: null },
    onSearch,
  };
  const { result } = renderHook(() => useLetterJump(jump));
  result.current(letter);
}

describe('useLetterJump', () => {
  it('never scrolls past the top of the page', () => {
    jumpTo('A', 10);

    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
  });

  it('counts what the page has already scrolled', () => {
    vi.stubGlobal('scrollY', 500);

    jumpTo('A', 100);

    expect(scrollTo).toHaveBeenCalledWith({ top: 528 });
  });

  it('stays where it is for a letter no row starts on', () => {
    jumpTo('Q', 400);

    expect(scrollTo).not.toHaveBeenCalled();
  });
});
