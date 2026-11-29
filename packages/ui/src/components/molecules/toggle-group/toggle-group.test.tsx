// @vitest-environment jsdom

import { act, cleanup, fireEvent, render as renderRaw, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onScreen } from '#ui/testing';
import { ToggleGroup } from './toggle-group.component';

const render = (ui: ReactElement, options?: { remote?: boolean }) =>
  renderRaw(onScreen(ui, options));

afterEach(cleanup);

function Formats(
  props: Readonly<Omit<Parameters<typeof ToggleGroup.Root>[0], 'label' | 'children'>>,
) {
  return (
    <ToggleGroup.Root label="Text formatting" {...props}>
      <ToggleGroup.Item value="bold" icon="bold" label="Bold" />
      <ToggleGroup.Item value="italic" icon="italic" label="Italic" />
      <ToggleGroup.Item value="underline" icon="underline" label="Underline" disabled />
    </ToggleGroup.Root>
  );
}

const member = (name: string) => screen.getByRole('button', { name });

const pressedOf = (name: string) => member(name).getAttribute('aria-pressed');

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('ToggleGroup', () => {
  it('is a named group whose members say whether they are pressed', () => {
    render(<Formats defaultValue={['italic']} />);

    expect(screen.getByRole('group', { name: 'Text formatting' })).toBeTruthy();
    expect([pressedOf('Bold'), pressedOf('Italic')]).toEqual(['false', 'true']);
  });

  it('holds several members pressed at once', () => {
    render(<Formats />);

    fireEvent.click(member('Bold'));
    fireEvent.click(member('Italic'));

    expect([pressedOf('Bold'), pressedOf('Italic')]).toEqual(['true', 'true']);
  });

  it('lets a member out on a second press', () => {
    render(<Formats defaultValue={['bold']} />);

    fireEvent.click(member('Bold'));

    expect(pressedOf('Bold')).toBe('false');
  });

  it('asks for the whole set when the values are owned', () => {
    const onValueChange = vi.fn();
    render(<Formats value={['bold']} onValueChange={onValueChange} />);

    fireEvent.click(member('Italic'));

    expect(onValueChange).toHaveBeenCalledWith(['bold', 'italic'], expect.anything());
    expect(pressedOf('Italic')).toBe('false');
  });

  it('keeps a disabled member out', () => {
    render(<Formats />);

    fireEvent.click(member('Underline'));

    expect(pressedOf('Underline')).toBe('false');
  });

  it('takes every member out of reach when the group is disabled', () => {
    render(<Formats disabled />);

    fireEvent.click(member('Bold'));

    expect(pressedOf('Bold')).toBe('false');
  });

  it('stands the members apart when given a gap, still as one named group', () => {
    render(<Formats gap={8} />);

    fireEvent.click(member('Italic'));

    expect(screen.getByRole('group', { name: 'Text formatting' })).toBeTruthy();
    expect(pressedOf('Italic')).toBe('true');
  });

  it('walks the row on the remote and presses the member it rests on', () => {
    render(<Formats />, { remote: true });
    press('ArrowRight');

    press('ArrowRight');
    press('Enter');

    expect([pressedOf('Bold'), pressedOf('Italic')]).toEqual(['false', 'true']);
  });

  it('names the part that was rendered outside its Root', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<ToggleGroup.Item value="bold" label="Bold" />)).toThrow(
      '<ToggleGroup.Item> must be used inside <ToggleGroup.Root>',
    );
  });
});
