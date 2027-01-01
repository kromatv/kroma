import { fireEvent, render, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { mouse } from '#ui/mouse.fixture';
import { declared, layout, measuring, onScreen } from '#ui/testing';
import { PICKS, Picks, type PicksProps } from './center-rail.fixtures';

const SIZE = { width: 200, gap: 10 };
const ROOM = 500;
const GRAB = 10;
const HALF_WAY = -GRAB - (SIZE.width + SIZE.gap) / 2;
const A_LITTLE = -GRAB - 20;
const NAMES = PICKS.map(({ name }) => name);

async function show(props: Pick<PicksProps, 'onOpen'> = {}) {
  const motion = vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const { container } = render(onScreen(<Picks {...SIZE} {...props} />));
  layout(measuring(container), { width: ROOM, height: 400 });
  await motion.mock.results[0]?.value;
}

const drawn = () => screen.getAllByRole('button').map((film) => film.getAttribute('aria-label'));

const control = (film: string) => screen.getByRole('button', { name: film });

const above = (from: Element): Element[] =>
  from.parentElement ? [from.parentElement, ...above(from.parentElement)] : [];

const moving = (from: Element, prop: string, says: string) =>
  above(from).find((node) => declared(node, prop)?.includes(says)) ?? document.body;

const rounded = (value: string | null | undefined) => Math.round(Number(value) * 100) / 100;

const WHOLE = { opacity: 1, scale: 1 };

const lookOf = (film: string) => {
  const place = moving(control(film), 'transform', 'scale');
  const scale = /scale\(([\d.]+)\)/.exec(declared(place, 'transform') ?? '')?.[1];
  return { opacity: rounded(declared(place, 'opacity')), scale: rounded(scale) };
};

const wordsOf = (film: string) => {
  const words = screen.getByText(film, { ignore: '[aria-label]' });
  const place = moving(words, 'opacity', '');
  return {
    opacity: rounded(declared(place, 'opacity')),
    hidden: words.closest('[aria-hidden="true"]') !== null,
  };
};

const rowAt = () =>
  declared(moving(control(NAMES[0] ?? ''), 'transform', 'translateX'), 'transform');

const coverOf = (film: string) =>
  moving(control(film), 'transform', 'scale').querySelector('[aria-hidden="true"][tabindex="-1"]');

const heldAt = (by: number) => ({ clientX: 250 + by, clientY: 100 });

function drag(by: number, until: number) {
  const film = control('The Lighthouse');
  mouse('mousedown', film, { ...heldAt(0), button: 0, stamp: 1000 });
  mouse('mousemove', film, { ...heldAt(Math.sign(by) * GRAB), buttons: 1, stamp: 1010 });
  mouse('mousemove', document.body, { ...heldAt(by), buttons: 1, stamp: until });
}

const letGo = (by: number, stamp: number) =>
  mouse('mouseup', document.body, { ...heldAt(by), stamp });

describe('<CenterRail>', () => {
  it('shows its first item whole, and the next one smaller and dimmer', async () => {
    await show();

    expect(lookOf('The Lighthouse')).toEqual(WHOLE);
    expect(lookOf('Northern Pass')).toEqual({ opacity: 0.45, scale: 0.9 });
  });

  it('reads the words of the item in the middle and no other', async () => {
    await show();

    expect(wordsOf('The Lighthouse')).toEqual({ opacity: 1, hidden: false });
    expect(wordsOf('Northern Pass')).toEqual({ opacity: 0, hidden: true });
  });

  it('follows the finger, both items half way between the two sizes', async () => {
    await show();

    drag(HALF_WAY, 1400);

    expect(lookOf('The Lighthouse')).toEqual(lookOf('Northern Pass'));
    expect(lookOf('Northern Pass').opacity).toBeCloseTo(0.72, 1);
  });

  it('takes the words away before the next ones come', async () => {
    await show();

    drag(HALF_WAY, 1400);

    expect(wordsOf('The Lighthouse').opacity).toBe(0);
    expect(wordsOf('Northern Pass').opacity).toBe(0);
  });

  it('goes back to where it was when the finger does', async () => {
    await show();
    const rested = rowAt();

    drag(HALF_WAY, 1400);
    mouse('mousemove', document.body, { ...heldAt(A_LITTLE), buttons: 1, stamp: 2400 });
    letGo(A_LITTLE, 2800);

    expect(rowAt()).toBe(rested);
    expect(lookOf('The Lighthouse')).toEqual(WHOLE);
  });

  it('moves one item at a swipe, however fast and long', async () => {
    await show();

    drag(-240, 1060);
    letGo(-240, 1070);

    expect(lookOf('Northern Pass')).toEqual(WHOLE);
    expect(wordsOf('Northern Pass').hidden).toBe(false);
  });

  it('brings an item beside the middle to it at a press, in place of following it', async () => {
    const onOpen = vi.fn();
    await show({ onOpen });

    fireEvent.click(coverOf('Northern Pass') ?? document.body);

    expect(lookOf('Northern Pass')).toEqual(WHOLE);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('follows the item in the middle at a press', async () => {
    const onOpen = vi.fn();
    await show({ onOpen });

    fireEvent.click(control('The Lighthouse'));

    expect(coverOf('The Lighthouse')).toBeNull();
    expect(onOpen).toHaveBeenCalledExactlyOnceWith('The Lighthouse');
  });

  it('brings the item the focus lands on to the middle', async () => {
    await show();

    fireEvent.focusIn(control('A Summer in Lisbon'));

    expect(lookOf('A Summer in Lisbon')).toEqual(WHOLE);
    expect(wordsOf('A Summer in Lisbon').hidden).toBe(false);
  });

  it('draws the items in view and the next one, then more as it turns', async () => {
    await show();
    const first = drawn();

    fireEvent.focusIn(control('A Summer in Lisbon'));
    fireEvent.focusIn(control('Northern Pass'));

    expect(first).toEqual(NAMES.slice(0, 4));
    expect(drawn()).toEqual(NAMES);
  });
});
