import { fireEvent, render, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { mouse } from '#ui/mouse.fixture';
import { declared, layout, measuring, onScreen } from '#ui/testing';
import { LIST, List, type ListProps } from './fold-rail.fixtures';

const SIZE = { open: 300, slice: 100, gap: 10, height: 200 };

const TEN = Array.from({ length: 10 }, (_, at) => `Film ${at}`);

async function show(props: Pick<ListProps, 'films' | 'onOpen'> = {}) {
  const motion = vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const { container } = render(onScreen(<List {...SIZE} {...props} />));
  layout(measuring(container), { width: 500, height: SIZE.height });
  await motion.mock.results[0]?.value;
}

const drawn = () => screen.getAllByRole('button').map((film) => film.getAttribute('aria-label'));

const control = (film: string) => screen.getByRole('button', { name: film });

const placeOf = (film: string) => {
  let node = control(film).parentElement;
  while (node && !declared(node, 'transform')) {
    node = node.parentElement;
  }
  return node ?? document.body;
};

const startOf = (film: string) =>
  Number.parseFloat(
    /translateX\(([-\d.]+)px\)/.exec(declared(placeOf(film), 'transform') ?? '')?.[1] ?? '',
  );

const coverOf = (film: string) =>
  placeOf(film).querySelector('[aria-hidden="true"][tabindex="-1"]');

const folded = () => LIST.filter((film) => coverOf(film) !== null);

const press = (film: string) => fireEvent.click(coverOf(film) ?? document.body);

const heldAt = (by: number) => ({ clientX: 400 + by, clientY: 100 });

function drag(by: number, until: number) {
  const film = control('The Lighthouse');
  mouse('mousedown', film, { ...heldAt(0), button: 0, stamp: 1000 });
  mouse('mousemove', film, { ...heldAt(Math.sign(by) * 10), buttons: 1, stamp: 1010 });
  mouse('mousemove', document.body, { ...heldAt(by), buttons: 1, stamp: until });
}

const letGo = (by: number, stamp: number) =>
  mouse('mouseup', document.body, { ...heldAt(by), stamp });

function moving(words: string, prop: string) {
  let node = screen.getByText(words).parentElement;
  while (node && !declared(node, prop)) {
    node = node.parentElement;
  }
  return node ?? document.body;
}

describe('<FoldRail>', () => {
  it('opens its first item and folds the others, each still a stop', async () => {
    await show();

    expect(folded()).toEqual(LIST.slice(1));
    expect(screen.getAllByRole('button')).toHaveLength(LIST.length);
  });

  it('opens a folded item at a press, in place of following it', async () => {
    const onOpen = vi.fn();
    await show({ onOpen });

    press('A Summer in Lisbon');

    expect(folded()).not.toContain('A Summer in Lisbon');
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('follows the open item at a press', async () => {
    const onOpen = vi.fn();
    await show({ onOpen });

    fireEvent.click(control('The Lighthouse'));

    expect(onOpen).toHaveBeenCalledExactlyOnceWith('The Lighthouse');
  });

  it('opens the item the focus lands on', async () => {
    await show();

    fireEvent.focusIn(control('Northern Pass'));

    expect(folded()).toEqual(LIST.filter((film) => film !== 'Northern Pass'));
  });

  it('opens the item a pointer stops on', async () => {
    await show();
    const cover = coverOf('Northern Pass') ?? document.body;

    fireEvent.mouseMove(document);
    fireEvent.pointerEnter(cover, { pointerType: 'mouse' });

    expect(folded()).not.toContain('Northern Pass');
  });

  it('opens the item beside the open one at a swipe, however fast and long', async () => {
    await show();

    drag(-380, 1060);
    letGo(-380, 1070);

    expect(folded()).toEqual(LIST.filter((film) => film !== 'Northern Pass'));
  });

  it('fades the shade where it stands, while the words slide away', async () => {
    await show();
    const words = moving('The Lighthouse', 'opacity');
    const shade = words.previousElementSibling ?? document.body;

    drag(-53, 1400);

    expect(declared(shade, 'opacity')).toBe(declared(words, 'opacity'));
    expect(Number(declared(shade, 'opacity'))).toBeCloseTo(0.5, 1);
    expect(declared(words, 'transform')).toContain('translateX');
    expect(declared(shade, 'transform')).toBeFalsy();
  });

  it('draws the items in view and the next two, and one more at each turn', async () => {
    await show({ films: TEN });
    const first = drawn();

    fireEvent.focusIn(control('Film 1'));

    expect(first).toEqual(TEN.slice(0, 5));
    expect(drawn()).toEqual(TEN.slice(0, 6));
  });

  it('keeps an item once it is drawn', async () => {
    await show({ films: TEN });
    fireEvent.focusIn(control('Film 4'));

    fireEvent.focusIn(control('Film 0'));

    expect(drawn()).toEqual(TEN.slice(0, 9));
  });

  it('ends a long row at the edge of its page', async () => {
    await show();
    const before = startOf('The Last Train');

    press('The Last Train');

    expect(before).toBeGreaterThan(startOf('The Last Train'));
    expect(startOf('The Last Train')).toBe(500 - SIZE.open);
  });
});
