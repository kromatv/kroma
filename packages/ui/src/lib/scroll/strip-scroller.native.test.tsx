import { act, fireEvent, render, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { beforeEach, expect, it, vi } from 'vitest';
import { DirectionContext } from '#ui/lib/language/direction';
import { layout } from '#ui/testing';
import { StripScroller } from './strip-scroller.component';
import type { StripScrollerProps } from './strip-scroller-types';

const host = vi.hoisted(() => ({ turns: true }));
vi.mock('#ui/lib/pointer/wheel-host', () => ({ scrollersTurn: () => host.turns }));

const onTravel = vi.fn();

const strip = (over: Partial<StripScrollerProps> = {}) => (
  <StripScroller
    axis="y"
    offset={0}
    reach={1000}
    surface={{ current: null }}
    inset={{}}
    onTravel={onTravel}
    {...over}
  >
    {({ offset, still }) => <Text>{`${offset} ${still}`}</Text>}
  </StripScroller>
);

const drawnAt = () => screen.getByText(/true|false/).textContent;

function parts() {
  const content = screen.getByText(/true|false/).parentElement;
  const scroller = content?.parentElement?.parentElement;
  if (!content || !scroller) {
    throw new Error('nothing scrolls the strip');
  }
  return { content, scroller };
}

const turnTo = (scrollTop: number) => fireEvent.scroll(parts().scroller, { target: { scrollTop } });

beforeEach(() => {
  host.turns = true;
  onTravel.mockReset();
  vi.useFakeTimers();
});

it('says how far a hand took it, and stays where the scroller holds it', () => {
  const { rerender } = render(strip());

  turnTo(250);
  rerender(strip({ offset: 250 }));

  expect(onTravel.mock.calls).toEqual([[250]]);
  expect(drawnAt()).toBe('0 false');
});

it('moves to where the focus goes from where a hand left it', () => {
  const { rerender } = render(strip());
  turnTo(250);
  rerender(strip({ offset: 250 }));

  rerender(strip({ offset: 400 }));

  expect(drawnAt()).toBe('150 false');
});

it('puts its scroller where the strip is once that rests, and hears no hand in it', () => {
  const { rerender } = render(strip());

  rerender(strip({ offset: 400 }));
  const early = parts().content.style.transform;
  act(() => void vi.advanceTimersByTime(1000));
  turnTo(400);

  expect(early).toBe('translateY(0px)');
  expect(parts().content.style.transform).toBe('translateY(400px)');
  expect(onTravel).not.toHaveBeenCalled();
});

it('stops at either end of the strip', () => {
  const { rerender } = render(strip());
  rerender(strip({ offset: 400 }));
  act(() => void vi.advanceTimersByTime(1000));

  turnTo(-30);
  rerender(strip({ offset: 0 }));
  act(() => void vi.advanceTimersByTime(100));
  turnTo(1430);

  expect(onTravel.mock.calls).toEqual([[0], [1000]]);
});

it('goes sideways for a row', () => {
  render(strip({ axis: 'x' }));

  fireEvent.scroll(parts().scroller, { target: { scrollLeft: 90 } });

  expect(onTravel.mock.calls).toEqual([[90]]);
});

it.each([
  { axis: 'y', long: { height: '1200px', width: '' }, wide: '' },
  { axis: 'x', long: { height: '', width: '1300px' }, wide: '300px' },
] as const)('is as long along $axis as the strip and what shows of it', ({ axis, long, wide }) => {
  render(strip({ axis }));

  layout(parts().scroller, { width: 300, height: 200 });

  const { content } = parts();
  expect(content.parentElement?.style).toMatchObject(long);
  expect(content.style.width).toBe(wide);
});

it('adds nothing around the strip where no hand turns a scroller, nor in a row that runs right to left', () => {
  host.turns = false;
  const { container, rerender } = render(strip({ offset: 40 }));
  const plain = container.innerHTML;

  host.turns = true;
  rerender(<DirectionContext value="rtl">{strip({ axis: 'x', offset: 40 })}</DirectionContext>);

  expect(drawnAt()).toBe('40 false');
  expect(container.innerHTML).toBe(plain);
});
