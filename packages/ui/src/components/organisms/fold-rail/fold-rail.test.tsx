import { fireEvent, render, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { declared, layout, measuring, onScreen } from '#ui/testing';
import { LIST, List } from './fold-rail.fixtures';

const SIZE = { open: 300, slice: 100, gap: 10, height: 200 };

async function show(onOpen?: (film: string) => void) {
  const motion = vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const { container } = render(onScreen(<List {...SIZE} onOpen={onOpen} />));
  layout(measuring(container), { width: 500, height: SIZE.height });
  await motion.mock.results[0]?.value;
}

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

describe('<FoldRail>', () => {
  it('opens its first item and folds the others, each still a stop', async () => {
    await show();

    expect(folded()).toEqual(LIST.slice(1));
    expect(screen.getAllByRole('button')).toHaveLength(LIST.length);
  });

  it('opens a folded item at a press, in place of following it', async () => {
    const onOpen = vi.fn();
    await show(onOpen);

    press('A Summer in Lisbon');

    expect(folded()).not.toContain('A Summer in Lisbon');
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('follows the open item at a press', async () => {
    const onOpen = vi.fn();
    await show(onOpen);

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

  it('ends a long row at the edge of its page', async () => {
    await show();
    const before = startOf('The Last Train');

    press('The Last Train');

    expect(before).toBeGreaterThan(startOf('The Last Train'));
    expect(startOf('The Last Train')).toBe(500 - SIZE.open);
  });
});
