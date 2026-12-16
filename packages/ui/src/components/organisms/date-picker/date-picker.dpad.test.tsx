// @vitest-environment jsdom

import { act, cleanup, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { I18nProvider } from '#ui/services/i18n';
import { wearsRing } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { DatePicker, type DatePickerSingleRootProps } from './date-picker.component';

function English({ children }: Readonly<{ children?: ReactNode }>) {
  return <I18nProvider locale="en">{children}</I18nProvider>;
}

const { clearPressGuard, render } = createInputTestHost({ wrapper: English });

afterEach(() => {
  cleanup();
  clearPressGuard();
});

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
  clearPressGuard();
}

function ringed(): string[] {
  return [...document.querySelectorAll<HTMLElement>('[aria-label]')]
    .filter((el) => wearsRing(el))
    .map((el) => el.getAttribute('aria-label') ?? '');
}

function Remote(props: Readonly<Omit<DatePickerSingleRootProps, 'children' | 'label'>>) {
  return (
    <FocusScope>
      <Focusable label="Behind" />
      <DatePicker.Root label="Date" defaultValue="2026-11-12" {...props}>
        <DatePicker.Trigger autoFocus />
        <DatePicker.Popup />
      </DatePicker.Root>
    </FocusScope>
  );
}

function Birthday() {
  return (
    <FocusScope>
      <DatePicker.Root label="Date of birth" defaultValue="2026-11-05">
        <DatePicker.Trigger autoFocus />
        <DatePicker.Popup caption="select" />
      </DatePicker.Root>
    </FocusScope>
  );
}

describe('<DatePicker> under a D-pad', () => {
  it('opens the calendar in a dialog on OK, with the ring on the day picked', () => {
    render(<Remote />);

    press('Enter');

    expect(screen.getByRole('dialog', { name: 'Date' })).toBeTruthy();
    expect(ringed()).toContain('Thursday, November 12, 2026');
  });

  it('keeps the arrows inside the calendar', () => {
    render(<Remote />);
    press('Enter');

    for (const key of ['ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']) {
      press(key);
    }

    expect(ringed()).not.toContain('Behind');
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('picks the day under the ring with OK and closes the dialog', () => {
    const onValueChange = vi.fn();
    render(<Remote onValueChange={onValueChange} />);
    press('Enter');

    press('ArrowRight');
    press('Enter');

    expect(onValueChange).toHaveBeenCalledWith(
      '2026-11-13',
      expect.objectContaining({ reason: 'pick' }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('gives the ring back to the trigger, which writes the new date', () => {
    render(<Remote />);
    press('Enter');

    press('ArrowDown');
    press('Enter');

    expect(ringed()).toEqual(['Date: November 19, 2026']);
  });

  it('closes on Back, keeps the date and says so', () => {
    const onOpenChange = vi.fn();
    render(<Remote onOpenChange={onOpenChange} />);
    press('Enter');

    press('ArrowRight');
    press('Escape');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: 'back' }),
    );
    expect(ringed()).toEqual(['Date: November 12, 2026']);
  });
});

describe('a <DatePicker> with a month and a year select under a D-pad', () => {
  it('opens the month select over the calendar, and a pick turns the calendar to it', () => {
    render(<Birthday />);
    press('Enter');
    press('ArrowUp');
    press('ArrowRight');
    press('Enter');

    press('ArrowDown');
    press('Enter');

    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('grid', { name: 'December 2026' })).toBeTruthy();
  });
});
