// @vitest-environment jsdom

import { cleanup, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from '#ui/components/atoms/button';
import { Focusable } from '#ui/components/atoms/focusable';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { declared, wearsRing, windowWidth } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { Popover, type PopoverRootProps } from './popover.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
  windowWidth(1024);
});

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

function lit(label: string): boolean {
  return wearsRing(screen.queryByLabelText(label));
}

function Remote(props: Readonly<Omit<PopoverRootProps, 'children'>>) {
  return (
    <FocusScope>
      <Focusable label="Behind" />
      <Popover.Root {...props}>
        <Popover.Trigger label="Open popover" autoFocus />
        <Popover.Popup>
          <Popover.Title>Dimensions</Popover.Title>
          <Button label="Narrow" autoFocus />
          <Button label="Wide" />
        </Popover.Popup>
      </Popover.Root>
    </FocusScope>
  );
}

function openByRemote() {
  press('Enter');
  clearPressGuard();
}

describe('<Popover> under a D-pad', () => {
  it('opens in a dialog on OK, with the ring on what it holds', () => {
    render(<Remote />);

    openByRemote();

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(lit('Narrow')).toBe(true);
  });

  it('keeps the arrows inside the popup', () => {
    render(<Remote />);
    openByRemote();

    for (const key of ['ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown']) {
      press(key);
    }

    expect(lit('Behind')).toBe(false);
    expect(lit('Narrow') || lit('Wide')).toBe(true);
  });

  it('closes on Back and says so', () => {
    const onOpenChange = vi.fn();
    render(<Remote onOpenChange={onOpenChange} />);
    openByRemote();

    press('Escape');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: 'back' }),
    );
  });

  it('takes the narrowest dialog that holds a width given in px', () => {
    render(
      <FocusScope>
        <Popover.Root defaultOpen>
          <Popover.Trigger label="Open popover" />
          <Popover.Popup width={722}>
            <Popover.Title>Dimensions</Popover.Title>
          </Popover.Popup>
        </Popover.Root>
      </FocusScope>,
    );

    expect(declared(screen.getByRole('dialog'), 'width')).toBe('960px');
  });

  it.each([
    [390, '320px'],
    [1440, '440px'],
  ])('steps by the pad a %ipx window gives the dialog', (width, step) => {
    windowWidth(width);

    render(
      <FocusScope>
        <Popover.Root defaultOpen>
          <Popover.Trigger label="Open popover" />
          <Popover.Popup width={256}>
            <Popover.Title>Rate</Popover.Title>
          </Popover.Popup>
        </Popover.Root>
      </FocusScope>,
    );

    expect(declared(screen.getByRole('dialog'), 'width')).toBe(step);
  });

  it('gives the ring back to the trigger once Back has closed it', () => {
    render(<Remote />);
    openByRemote();

    press('Escape');

    expect(lit('Open popover')).toBe(true);
  });
});
