import { RING_ROOM, Text } from '@kromatv/ui/kit';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SlidingList } from './sliding-list.component';
import { LINE_H } from './use-list-travel.hook';

const { render } = createInputTestHost();

const ROWS = 5;
const lines = (count: number) => Array.from({ length: count }, (_, place) => `Line ${place}`);

const list = (count: number, at: number, asked = 0) =>
  onScreen(
    <SlidingList
      data={lines(count)}
      at={at}
      rows={ROWS}
      asked={asked}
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

function around(line: string): CSSStyleDeclaration[] {
  const styles: CSSStyleDeclaration[] = [];
  for (let node = screen.getByText(line).parentElement; node; node = node.parentElement) {
    styles.push(getComputedStyle(node));
  }
  return styles;
}

const topOf = (line: string) => around(line).find(({ position }) => position === 'absolute')?.top;

/** Whether the page got the turn too. */
const turn = (deltaY: number): boolean =>
  fireEvent.wheel(screen.getAllByText(/^Line /)[0] ?? document.body, { deltaY });

const press = () => fireEvent.keyDown(document.body, { key: 'ArrowDown' });

const standsAt = () => 0 - Number(/translateY\((-?[\d.]+)px\)/.exec(glide().style.transform)?.[1]);

/** Past the last turn of a wheel, which holds the page back a moment. */
const rested = () => act(() => void vi.advanceTimersByTime(1000));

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

  it('puts each line under the one before', () => {
    render(list(100, 3));

    const tops = ['Line 0', 'Line 4'].map(topOf);
    expect(tops).toEqual(['0px', `${4 * LINE_H}px`]);
  });

  it.each([
    ['its lines when they all show', 3, 3],
    ['the lines it shows at once', 100, ROWS],
  ])('is as tall as %s', (_, count, shown) => {
    render(list(count, 0));

    const heights = around('Line 0').map(({ height }) => height);
    expect(heights).toContain(`${shown * LINE_H + RING_ROOM * 2}px`);
    expect(heights).toContain(`${count * LINE_H}px`);
  });

  it('is ready to slide as it opens', () => {
    render(list(100, 40));

    expect(glide().style.transitionDuration).toBe('240ms');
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

describe('a list under a wheel', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('goes as far as the wheel turned, and stays there', () => {
    render(list(100, 40));

    turn(LINE_H * 20);
    turn(30);
    rested();

    expect(standsAt()).toBe(LINE_H * 59 + 30);
  });

  it('keeps the line the remote is at mounted, with the one on either side', () => {
    render(list(100, 40));

    turn(LINE_H * 30);

    expect(mounted()).toEqual([...lines(100).slice(39, 42), ...lines(100).slice(63, 80)]);
  });

  it('goes up to its first line', () => {
    render(list(100, 40));

    turn(LINE_H * -39);

    expect(standsAt()).toBe(0);
  });

  it('leaves the wheel to the page when every line shows', () => {
    render(list(3, 0));

    expect(turn(LINE_H)).toBe(true);
  });

  it.each([
    { does: 'stays for the first line it shows', turned: 21, at: 60, stands: 60 },
    { does: 'stays for the last line it shows', turned: 21, at: 64, stands: 60 },
    { does: 'goes back to a line it does not', turned: 21, at: 41, stands: 40 },
    { does: 'goes back to a line it shows the end of', turned: 21.5, at: 60, stands: 59 },
    { does: 'goes on to a line it shows the start of', turned: 21.5, at: 65, stands: 64 },
  ])('$does once the remote comes to it', ({ turned, at, stands }) => {
    const { rerender } = render(list(100, 40));
    turn(LINE_H * turned);
    rested();

    press();
    rerender(list(100, at));

    expect(standsAt()).toBe(LINE_H * stands);
  });

  it('goes back to the line of the remote when asked to', () => {
    const { rerender } = render(list(100, 40));
    turn(LINE_H * 3);
    rested();

    rerender(list(100, 40, 1));

    expect(standsAt()).toBe(LINE_H * 39);
  });

  it('stops at its last line, and leaves the page the next turn', () => {
    render(list(7, 0));

    const first = turn(LINE_H * 5);
    const same = turn(LINE_H);
    rested();
    const next = turn(LINE_H);

    expect(standsAt()).toBe(LINE_H * 2);
    expect([first, same, next]).toEqual([false, false, true]);
  });
});
