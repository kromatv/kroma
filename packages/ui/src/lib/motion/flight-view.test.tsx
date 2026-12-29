import { render, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeTimers, pass } from '#ui/timers.fixture';
import { ease } from './ease';
import { FlightView } from './flight-view.component';

const TILE = { left: 100, top: 400, width: 200, height: 300 };
const AT_TILE = 'translateX(-1000px) translateY(50px) scale(0.5)';
const HOME = 'translateX(0px) translateY(0px) scale(1)';

fakeTimers();

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(1000, 200, 400, 600),
  );
});

interface At {
  landed: boolean;
  source: typeof TILE | null | undefined;
}

const poster = (at: At) => (
  <FlightView {...at} width={400} ms={380} easing={ease.glide}>
    <Text>poster</Text>
  </FlightView>
);

function box() {
  const seen = screen.getByText('poster').parentElement;
  const flying = seen?.parentElement;
  return {
    at: flying?.style.transform,
    ms: flying?.style.transitionDuration,
    opacity: seen?.style.opacity,
  };
}

describe('<FlightView>', () => {
  it('is put over the tile with no motion, then flies to its place', () => {
    render(poster({ landed: true, source: TILE }));
    const placed = box();

    pass(40);

    expect(placed).toEqual({ at: AT_TILE, ms: '0ms', opacity: '0' });
    expect(box()).toEqual({ at: HOME, ms: '380ms', opacity: '1' });
  });

  it('goes back over the tile, and fades as it arrives', () => {
    const { rerender } = render(poster({ landed: true, source: TILE }));
    pass(40);

    rerender(poster({ landed: false, source: TILE }));

    expect(box()).toEqual({ at: AT_TILE, ms: '380ms', opacity: '0' });
    expect(screen.getByText('poster').parentElement?.style.transitionDelay).toBe('260ms');
  });

  it('fades in where it stands when it comes out of nothing', () => {
    render(poster({ landed: true, source: null }));
    pass(40);

    expect(box().at).toBe(HOME);
    expect(box().opacity).toBe('1');
  });

  it('stays unseen until its tile has been measured', () => {
    render(poster({ landed: true, source: undefined }));
    pass(40);

    expect(box().opacity).toBe('0');
  });
});
