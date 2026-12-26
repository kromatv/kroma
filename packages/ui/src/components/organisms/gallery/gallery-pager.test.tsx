import { act, fireEvent, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { onScreen } from '#ui/testing';
import { GalleryPager } from './gallery-pager.component';

const WIDTH = 800;
const PICTURES = ['one', 'two', 'three'].map((name) => <Text key={name}>{name}</Text>);

const pager = (at: number, onChange = vi.fn()) =>
  onScreen(
    <GalleryPager pictures={PICTURES} width={WIDTH} height={500} at={at} onChange={onChange} />,
  );

function rowOf(container: Element): HTMLElement {
  const row = [...container.querySelectorAll('div')].find(
    (node) => getComputedStyle(node).overflowX === 'auto',
  );
  if (!row) {
    throw new Error('no scroller');
  }
  return row;
}

function swipeTo(row: HTMLElement, x: number) {
  row.scrollLeft = x;
  fireEvent.scroll(row);
  act(() => {
    vi.runAllTimers();
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

describe('the pictures of a gallery, one at a time', () => {
  it.each([0, 1, 2])('opens on the picture it is given, number %i', (at) => {
    const { container } = render(pager(at));

    expect(rowOf(container).scrollLeft).toBe(at * WIDTH);
  });

  it('jumps without running past the pictures between', () => {
    const { container, rerender } = render(pager(0));
    const row = rowOf(container);
    const scroll = vi.fn();
    row.scroll = scroll;

    rerender(pager(2));

    expect(scroll).toHaveBeenCalledWith(
      expect.objectContaining({ left: 2 * WIDTH, behavior: 'auto' }),
    );
  });

  it('jumps to another picture, and does not report that one back', () => {
    const onChange = vi.fn();
    const { container, rerender } = render(pager(0, onChange));

    rerender(pager(1, onChange));
    fireEvent.scroll(rowOf(container));

    expect(rowOf(container).scrollLeft).toBe(WIDTH);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('says which picture a finger scrolled to, once it is the most of the view', () => {
    const onChange = vi.fn();
    const { container } = render(pager(0, onChange));

    swipeTo(rowOf(container), WIDTH * 0.4);
    swipeTo(rowOf(container), WIDTH * 0.6);

    expect(onChange.mock.calls).toEqual([[1]]);
  });

  it('leaves the row under the finger that moved it', () => {
    const { container, rerender } = render(pager(0));

    swipeTo(rowOf(container), WIDTH * 0.6);
    rerender(pager(1));

    expect(rowOf(container).scrollLeft).toBe(WIDTH * 0.6);
  });
});
