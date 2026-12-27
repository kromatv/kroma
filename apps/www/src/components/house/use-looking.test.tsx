import { fireEvent, render, renderHook } from '@testing-library/react';
import { useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { Looking } from '#site/lib/house/look';
import { useLooking } from './use-looking.hook';

const AN_AGE = 100;

interface HouseProps {
  onLook: (looking: Looking) => void;
}

function House({ onLook }: Readonly<HouseProps>) {
  const { box, looking, handlers } = useLooking();
  useEffect(() => onLook(looking), [looking, onLook]);
  return <div ref={box} data-testid="house" {...handlers} />;
}

function houseAt(top: number) {
  const onLook = vi.fn<HouseProps['onLook']>();
  const { getByTestId, unmount } = render(<House onLook={onLook} />);
  const house = getByTestId('house');
  const hold = vi.fn();
  house.setPointerCapture = hold;
  vi.spyOn(house, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, top, 400, 200));
  fireEvent.scroll(window);
  const lookAfter = (seconds: number) => onLook.mock.calls[0]?.[0].step(seconds);
  return { house, hold, unmount, lookAfter };
}

function houseInTheMiddle() {
  return houseAt((innerHeight - 200) / 2);
}

type Pointed = MouseEventInit & { pointerType?: string };

function point(house: HTMLElement, type: 'pointermove' | 'pointerdown', about: Pointed) {
  const { pointerType = 'mouse', movementX = 0, ...rest } = about;
  const event = new MouseEvent(type, { bubbles: true, ...rest });
  for (const [name, value] of Object.entries({ pointerType, movementX, pointerId: 7 })) {
    Object.defineProperty(event, name, { value });
  }
  fireEvent(house, event);
}

describe('useLooking', () => {
  it('leans after the mouse, from one corner of the house to the other', () => {
    const { house, lookAfter } = houseInTheMiddle();

    point(house, 'pointermove', { clientX: 400, clientY: (innerHeight - 200) / 2 });

    expect(lookAfter(AN_AGE)?.yaw).toBeCloseTo(2.5, 5);
    expect(lookAfter(AN_AGE)?.pitch).toBeCloseTo(1.6, 5);
  });

  it('goes back once the pointer leaves', () => {
    const { house, lookAfter } = houseInTheMiddle();
    point(house, 'pointermove', { clientX: 400, clientY: 0 });

    fireEvent.pointerLeave(house);

    expect(lookAfter(AN_AGE)?.yaw).toBeCloseTo(0, 5);
    expect(lookAfter(AN_AGE)?.pitch).toBeCloseTo(0, 5);
  });

  it('turns with a finger that holds it, wherever the finger goes', () => {
    const { house, hold, lookAfter } = houseInTheMiddle();

    point(house, 'pointerdown', { buttons: 1 });
    point(house, 'pointermove', { buttons: 1, movementX: 80, pointerType: 'touch' });

    expect(hold).toHaveBeenCalledWith(7);
    expect(lookAfter(1)?.yaw).toBeCloseTo(-15, 1);
  });

  it('does not lean after a finger that only passes', () => {
    const { house, lookAfter } = houseInTheMiddle();

    point(house, 'pointermove', { clientX: 400, clientY: 0, pointerType: 'touch' });

    expect(lookAfter(AN_AGE)?.yaw).toBeCloseTo(0, 5);
  });

  it('stands still while there is no house on the page', () => {
    const { result } = renderHook(() => useLooking());

    fireEvent.scroll(window);

    expect(result.current.looking.step(AN_AGE).yaw).toBeCloseTo(0, 5);
  });

  it('turns as the page scrolls past it, until it is gone', () => {
    const { lookAfter, unmount } = houseAt(innerHeight - 100);
    expect(lookAfter(AN_AGE)?.yaw).toBeCloseTo(-3.5, 5);

    unmount();

    expect(() => fireEvent.scroll(window)).not.toThrow();
  });
});
