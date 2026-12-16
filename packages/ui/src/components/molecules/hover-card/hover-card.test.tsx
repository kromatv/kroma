// @vitest-environment jsdom

import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { Text } from '#ui/components/atoms/text';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { wearsRing } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { HoverCard, type HoverCardRootProps } from './hover-card.component';

const { clearPressGuard, render } = createInputTestHost();

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  clearPressGuard();
  vi.useRealTimers();
});

function Profile(props: Readonly<Omit<HoverCardRootProps, 'children'>>) {
  return (
    <HoverCard.Root openDelay={100} closeDelay={200} {...props}>
      <HoverCard.Trigger variant="ghost" label="Hover Here" />
      <HoverCard.Popup>
        <Text>@nextjs</Text>
      </HoverCard.Popup>
    </HoverCard.Root>
  );
}

function trigger() {
  return screen.getByRole('button', { name: 'Hover Here' });
}

function card() {
  return screen.queryByText('@nextjs');
}

function wait(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function rest() {
  fireEvent.mouseMove(document);
  fireEvent.pointerEnter(trigger());
}

describe('<HoverCard> under a pointer', () => {
  it('opens once the pointer has rested on the trigger for the open delay', () => {
    render(<Profile />);
    rest();

    wait(99);
    const early = card();
    wait(1);

    expect(early).toBeNull();
    expect(card()).toBeTruthy();
  });

  it('ignores a trigger that arrives under a pointer nobody moved', () => {
    render(<Profile />);

    fireEvent.pointerEnter(trigger());
    wait(100);

    expect(card()).toBeNull();
  });

  it('closes after the close delay once the pointer leaves the trigger', () => {
    const onOpenChange = vi.fn();
    render(<Profile onOpenChange={onOpenChange} />);
    rest();
    wait(100);

    fireEvent.pointerLeave(trigger());
    wait(200);

    expect(card()).toBeNull();
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: 'hover' }),
    );
  });

  it('stays open while the pointer crosses from the trigger into the card', () => {
    render(<Profile />);
    rest();
    wait(100);
    const box = card()?.parentElement;

    fireEvent.pointerLeave(trigger());
    fireEvent.pointerEnter(box ?? document.body);
    wait(500);

    expect(card()).toBeTruthy();
  });

  it('opens on a pointer resting on a control of your own', () => {
    render(
      <HoverCard.Root openDelay={0}>
        <HoverCard.Trigger asChild>
          <Focusable label="@nextjs" />
        </HoverCard.Trigger>
        <HoverCard.Popup>
          <Text>The React Framework</Text>
        </HoverCard.Popup>
      </HoverCard.Root>,
    );

    fireEvent.mouseMove(document);
    fireEvent.pointerEnter(screen.getByLabelText('@nextjs'));
    wait(0);

    expect(screen.getByText('The React Framework')).toBeTruthy();
  });
});

describe('<HoverCard> under a keyboard', () => {
  it('opens while the trigger holds the focus, and Escape closes it', () => {
    const onOpenChange = vi.fn();
    render(<Profile onOpenChange={onOpenChange} />);
    act(() => trigger().focus());
    wait(100);

    fireEvent.keyDown(trigger(), { key: 'Escape' });

    expect(card()).toBeNull();
    expect(onOpenChange.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
      [true, 'focus'],
      [false, 'escape'],
    ]);
  });
});

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('<HoverCard> under a D-pad', () => {
  it('opens while the ring rests on the trigger', () => {
    render(
      <FocusScope>
        <HoverCard.Root openDelay={100}>
          <HoverCard.Trigger label="Hover Here" autoFocus />
          <HoverCard.Popup>
            <Text>@nextjs</Text>
          </HoverCard.Popup>
        </HoverCard.Root>
      </FocusScope>,
    );

    wait(100);

    expect(card()).toBeTruthy();
  });

  it('lets the arrows move on past it, and closes once they have', () => {
    const onOpenChange = vi.fn();
    render(
      <FocusScope>
        <HoverCard.Root openDelay={100} closeDelay={200} onOpenChange={onOpenChange}>
          <HoverCard.Trigger label="Hover Here" autoFocus />
          <HoverCard.Popup>
            <Text>@nextjs</Text>
          </HoverCard.Popup>
        </HoverCard.Root>
        <Focusable label="Next" />
      </FocusScope>,
    );
    wait(100);

    press('ArrowDown');
    wait(200);

    expect(wearsRing(screen.getByLabelText('Next'))).toBe(true);
    expect(card()).toBeNull();
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: 'focus' }),
    );
  });
});

describe('a part of a <HoverCard>', () => {
  it('refuses to render outside a Root', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<HoverCard.Popup>@nextjs</HoverCard.Popup>)).toThrow(
      '<HoverCard.Popup> must be used inside <HoverCard.Root>',
    );
  });
});
