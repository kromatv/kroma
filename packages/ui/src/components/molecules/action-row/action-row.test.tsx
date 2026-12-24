// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from '#ui/components/atoms/button';
import { declared, windowWidth } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { ActionRow } from './action-row.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
  windowWidth(0);
});

function row(): HTMLElement {
  render(
    <ActionRow>
      <Button variant="ghost" label="Cancel" onPress={vi.fn()} />
      <Button label="Save" onPress={vi.fn()} />
    </ActionRow>,
  );
  const line = screen.getByLabelText('Save').parentElement;
  return (line?.childElementCount === 1 ? line.parentElement : line) ?? document.body;
}

describe('the buttons that end a form', () => {
  it('share the whole width of a phone, each half of it at least', () => {
    windowWidth(390);

    const shares = [...row().children];

    expect(shares.map((share) => declared(share, 'flexGrow'))).toEqual(['1', '1']);
    expect(shares.map((share) => declared(share, 'minWidth'))).toEqual(['45%', '45%']);
  });

  it('stand one over the other on a phone, the action on top, when they do not fit', () => {
    windowWidth(390);

    expect(declared(row(), 'flexWrap')).toBe('wrap-reverse');
  });

  it('keep their own width at the end of the line where there is room', () => {
    windowWidth(1024);

    const line = row();

    expect(declared(line, 'justifyContent')).toBe('flex-end');
    expect(line.children[0]).toBe(screen.getByLabelText('Cancel'));
  });

  it('give the one button that is there the whole width', () => {
    const save = vi.fn();
    windowWidth(390);

    render(
      <ActionRow>
        {null}
        <Button label="Save" onPress={save} />
      </ActionRow>,
    );
    fireEvent.click(screen.getByLabelText('Save'));

    expect(screen.getByLabelText('Save').parentElement?.parentElement?.childElementCount).toBe(1);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('draw no line when there is no button', () => {
    const { container } = render(<ActionRow>{null}</ActionRow>);

    expect(container.firstElementChild).toBeNull();
  });
});
