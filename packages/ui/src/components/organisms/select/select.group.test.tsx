// @vitest-environment jsdom

import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { declared, layout } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { Select, type SelectPresentation } from './select.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

const ROW_HEIGHT = 40;
const FOLD = 120;

function press(el: HTMLElement, key = 'Enter') {
  el.focus();
  fireEvent.keyDown(el, { key });
  fireEvent.keyUp(el, { key });
}

interface ProduceProps {
  presentation?: SelectPresentation;
  defaultOpen?: boolean;
  onValueChange?: (next: string) => void;
}

function Produce({ presentation = 'panel', defaultOpen, onValueChange }: Readonly<ProduceProps>) {
  return (
    <Select.Root
      label="Produce"
      placeholder="Select a fruit"
      presentation={presentation}
      defaultOpen={defaultOpen}
      onValueChange={onValueChange}
    >
      <Select.Trigger />
      <Select.Group>
        <Select.GroupLabel>Fruits</Select.GroupLabel>
        <Select.Item value="apple">Apple</Select.Item>
        <Select.Item value="banana">Banana</Select.Item>
      </Select.Group>
      <Select.Separator />
      <Select.Group>
        <Select.GroupLabel>Vegetables</Select.GroupLabel>
        <Select.Item value="carrot">Carrot</Select.Item>
        <Select.Item value="spinach">Spinach</Select.Item>
      </Select.Group>
    </Select.Root>
  );
}

function scrollerOf(): HTMLElement {
  const scroller = screen.getByRole('listbox').firstElementChild;
  if (!(scroller instanceof HTMLElement)) {
    throw new TypeError('the listbox holds no scroller');
  }
  return scroller;
}

function scrolled(scroller: HTMLElement): () => number {
  let top = 0;
  Object.defineProperty(scroller, 'scrollTop', {
    configurable: true,
    get: () => top,
    set: (next: number) => {
      top = next;
    },
  });
  return () => top;
}

describe('a disabled <Select>', () => {
  it('fades its trigger', () => {
    render(
      <Select.Root label="Fruit" placeholder="Select a fruit" disabled>
        <Select.Trigger />
        <Select.Item value="apple">Apple</Select.Item>
      </Select.Root>,
    );

    expect(declared(screen.getByRole('combobox'), 'opacity')).toBe('0.5');
  });
});

describe('a <Select> whose options are grouped', () => {
  it('draws nothing of a group where it is written', () => {
    render(<Produce />);

    expect(screen.queryByText('Fruits')).toBeNull();
  });

  it('names each group by its label, over the options it holds', () => {
    render(<Produce defaultOpen />);

    const fruits = screen.getByRole('group', { name: 'Fruits' });

    expect(
      within(fruits)
        .getAllByRole('option')
        .map((row) => row.textContent),
    ).toEqual(['Apple', 'Banana']);
  });

  it('walks the keys past a label and a rule into the next group', () => {
    const onValueChange = vi.fn();
    render(<Produce onValueChange={onValueChange} />);
    const trigger = screen.getByRole('combobox');
    press(trigger);

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    press(trigger);

    expect(onValueChange).toHaveBeenCalledWith('carrot', expect.anything());
  });

  it('draws the groups in the dialog a D-pad opens', () => {
    render(
      <FocusScope>
        <Produce presentation="dialog" defaultOpen />
      </FocusScope>,
    );

    const vegetables = within(screen.getByRole('dialog')).getByRole('group', {
      name: 'Vegetables',
    });

    expect(within(vegetables).getAllByRole('option')).toHaveLength(2);
  });

  it('keeps a grouped row in sight, counting where its group sits', () => {
    render(<Produce />);
    const trigger = screen.getByRole('combobox');
    press(trigger);
    const scroller = scrollerOf();
    const top = scrolled(scroller);
    layout(scroller, { height: FOLD });
    const spinach = screen.getByRole('option', { name: 'Spinach' });
    layout(spinach, { y: 2 * ROW_HEIGHT, height: ROW_HEIGHT });
    layout(screen.getByRole('group', { name: 'Vegetables' }), { y: 3 * ROW_HEIGHT });

    fireEvent.keyDown(trigger, { key: 'End' });

    expect(top()).toBe(6 * ROW_HEIGHT - FOLD);
  });
});
