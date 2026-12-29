import { Text } from '@kromatv/ui/kit';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LINE_H, SlidingList } from './sliding-list.component';

const { render } = createInputTestHost();

const ROWS = 5;
const lines = (count: number) => Array.from({ length: count }, (_, place) => `Line ${place}`);

const list = (count: number, at: number) =>
  onScreen(
    <SlidingList
      data={lines(count)}
      at={at}
      rows={ROWS}
      renderLine={(line, place) => <Text key={place}>{line}</Text>}
    />,
    { remote: true },
  );

const mounted = () => screen.getAllByText(/^Line /).map((line) => line.textContent);

function glide(): HTMLElement {
  let node = screen.getAllByText(/^Line /)[0]?.parentElement ?? document.body;
  while (!node.style.transform && node.parentElement) {
    node = node.parentElement;
  }
  return node;
}

describe('a list that slides under the remote', () => {
  it('mounts the lines on screen and six on either side of them', () => {
    render(list(100, 40));

    expect(mounted()).toEqual(lines(100).slice(33, 50));
  });

  it.each([
    ['the first line', 0, 0],
    ['the second line', 1, 0],
    ['a line further down, second from the top', 40, 39],
    ['the last line, at the foot of the window', 99, 95],
  ])('slides to %s', (_, at, top) => {
    render(list(100, at));

    expect(glide().style.transform).toContain(`translateY(${-top * LINE_H}px)`);
  });

  it.each([
    ['slides to a line a window away', 45, '240ms'],
    ['is at once at one further than that', 46, '0ms'],
  ])('%s', (_, at, takes) => {
    const { rerender } = render(list(100, 40));

    rerender(list(100, at));

    expect(glide().style.transitionDuration).toBe(takes);
  });
});
