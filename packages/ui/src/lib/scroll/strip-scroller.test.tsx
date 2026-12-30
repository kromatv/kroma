import { act, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { Text, View } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StripScroller } from './strip-scroller.component';
import type { StripScrollerProps } from './strip-scroller-types';

const REACH = 1000;

const onTravel = vi.fn();

function Strip(place: Readonly<Pick<StripScrollerProps, 'axis' | 'offset'>>) {
  const surface = useRef<View>(null);
  return (
    <View ref={surface}>
      <StripScroller {...place} reach={REACH} surface={surface} inset={{}} onTravel={onTravel}>
        {({ offset, still }) => <Text>{`${offset} ${still}`}</Text>}
      </StripScroller>
    </View>
  );
}

const drawn = () => screen.getByText(/true|false/);

/** Whether the page got the turn too. */
function turn(delta: Pick<WheelEventInit, 'deltaX' | 'deltaY'>): boolean {
  const wheel = createEvent.wheel(drawn(), delta);
  fireEvent(drawn(), wheel);
  return !wheel.defaultPrevented;
}

beforeEach(() => {
  onTravel.mockReset();
  vi.useFakeTimers();
});

describe('a strip under the wheel of a browser', () => {
  it('goes on from where the last turn took it, drawn there or not', () => {
    render(<Strip axis="y" offset={40} />);

    const left = [-40, 10, 15].map((deltaY) => turn({ deltaY }));

    expect(onTravel.mock.calls).toEqual([[0], [10], [25]]);
    expect(left).toEqual([false, false, false]);
  });

  it('follows the wheel without sliding, and slides again once it rests', () => {
    render(<Strip axis="y" offset={0} />);

    turn({ deltaY: 50 });
    const turning = drawn().textContent;
    act(() => void vi.advanceTimersByTime(200));

    expect(turning).toBe('0 true');
    expect(drawn().textContent).toBe('0 false');
  });

  it('leaves the wheel to the page at its end', () => {
    render(<Strip axis="y" offset={REACH} />);

    expect(turn({ deltaY: 50 })).toBe(true);
    expect(onTravel).not.toHaveBeenCalled();
  });

  it('keeps a turn sideways at its end, which would take the browser back a page', () => {
    render(<Strip axis="x" offset={0} />);

    expect(turn({ deltaX: -50 })).toBe(false);
    expect(onTravel).not.toHaveBeenCalled();
  });
});
