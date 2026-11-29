// @vitest-environment jsdom

import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IconButton } from '#ui/components/atoms/icon-button';
import { I18nProvider } from '#ui/services/i18n';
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

function Picker(props: Readonly<Omit<DatePickerSingleRootProps, 'children'>>) {
  return (
    <DatePicker.Root label="Date" {...props}>
      <DatePicker.Trigger />
      <DatePicker.Popup defaultMonth="2026-11" />
    </DatePicker.Root>
  );
}

const trigger = () => screen.getByRole('button', { name: /^Date/u });

function press(element: HTMLElement) {
  act(() => {
    fireEvent.click(element);
  });
  clearPressGuard();
}

const day = (name: string) => screen.getByRole('gridcell', { name });

describe('<DatePicker> under a pointer', () => {
  it('shows the placeholder until a date is picked', () => {
    render(<Picker />);

    expect(trigger().textContent).toBe('Pick a date');
  });

  it('takes the placeholder it is given', () => {
    render(<Picker placeholder="Select date" />);

    expect(trigger().textContent).toBe('Select date');
  });

  it('opens the calendar off the trigger, named after the field', () => {
    render(<Picker />);

    press(trigger());

    expect(screen.getByRole('dialog', { name: 'Date' })).toBeTruthy();
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
  });

  it('picks a day, closes the calendar and writes the date in the field', () => {
    const onValueChange = vi.fn();
    render(<Picker onValueChange={onValueChange} />);
    press(trigger());

    press(day('Thursday, November 12, 2026'));

    expect(onValueChange).toHaveBeenCalledWith(
      '2026-11-12',
      expect.objectContaining({ reason: 'pick' }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger().textContent).toBe('November 12, 2026');
  });

  it('announces the date picked with the name of the field', () => {
    render(<Picker defaultValue="2026-11-12" />);

    expect(trigger().getAttribute('aria-label')).toBe('Date: November 12, 2026');
  });

  it('closes on a press on the day already picked, reporting no change', () => {
    const onValueChange = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <Picker
        defaultValue="2026-11-12"
        onValueChange={onValueChange}
        onOpenChange={onOpenChange}
      />,
    );
    press(trigger());

    press(day('Thursday, November 12, 2026'));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onValueChange).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: 'pick' }),
    );
  });

  it('asks a controlled caller and keeps the date it is given', () => {
    const onValueChange = vi.fn();
    render(<Picker value={null} onValueChange={onValueChange} />);
    press(trigger());

    press(day('Thursday, November 12, 2026'));

    expect(onValueChange).toHaveBeenCalledWith('2026-11-12', expect.anything());
    expect(trigger().textContent).toBe('Pick a date');
  });

  it('cannot be opened while disabled', () => {
    render(<Picker disabled />);

    press(trigger());

    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('a <DatePicker> with a month and a year select', () => {
  it('stays open while a month is picked from its caption', () => {
    render(
      <DatePicker.Root label="Date of birth">
        <DatePicker.Trigger />
        <DatePicker.Popup defaultMonth="2026-11" caption="select" />
      </DatePicker.Root>,
    );
    press(trigger());
    press(screen.getByRole('combobox', { name: 'Month: November' }));

    const march = screen.getAllByRole('option').find((option) => option.textContent === 'March');
    act(() => {
      fireEvent.pointerDown(march ?? document.body);
    });
    press(march ?? document.body);

    expect(screen.getByRole('grid', { name: 'March 2026' })).toBeTruthy();
  });
});

function Stay(props: Readonly<{ onValueChange?: () => void }>) {
  return (
    <DatePicker.Root label="Stay" range {...props}>
      <DatePicker.Trigger icon="calendar" />
      <DatePicker.Popup defaultMonth="2026-01" numberOfMonths={2} />
    </DatePicker.Root>
  );
}

describe('a <DatePicker> under range', () => {
  it('stays open after the first press and closes on the second', () => {
    const onValueChange = vi.fn();
    render(<Stay onValueChange={onValueChange} />);
    press(screen.getByRole('button', { name: 'Stay' }));

    press(day('Tuesday, January 20, 2026'));
    const between = screen.queryByRole('dialog');
    press(day('Monday, February 9, 2026'));

    expect(between).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onValueChange).toHaveBeenCalledWith(
      { from: '2026-01-20', to: '2026-02-09' },
      expect.objectContaining({ reason: 'span' }),
    );
  });

  it('writes both ends of the span in the field', () => {
    render(
      <DatePicker.Root label="Stay" range defaultValue={{ from: '2026-01-20', to: '2026-02-09' }}>
        <DatePicker.Trigger />
        <DatePicker.Popup />
      </DatePicker.Root>,
    );

    expect(screen.getByRole('button').textContent).toBe('Jan 20, 2026 - Feb 9, 2026');
  });
});

describe('the words of a <DatePicker>', () => {
  it('writes the date and the placeholder in the reader language', () => {
    render(
      <I18nProvider locale="fr">
        <DatePicker.Root label="Date" defaultValue="2026-11-12">
          <DatePicker.Trigger />
          <DatePicker.Popup />
        </DatePicker.Root>
        <DatePicker.Root label="Fin">
          <DatePicker.Trigger />
          <DatePicker.Popup />
        </DatePicker.Root>
      </I18nProvider>,
    );

    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      '12 novembre 2026',
      'Choisir une date',
    ]);
  });
});

describe('a <DatePicker.Trigger> handed to a control of your own', () => {
  it('opens the calendar from that control and marks it expanded', () => {
    render(
      <DatePicker.Root label="Subscription Date">
        <DatePicker.Trigger asChild>
          <IconButton icon="calendar" label="Select date" />
        </DatePicker.Trigger>
        <DatePicker.Popup />
      </DatePicker.Root>,
    );
    const own = screen.getByRole('button', { name: 'Select date' });

    press(own);

    expect(screen.getByRole('dialog', { name: 'Subscription Date' })).toBeTruthy();
    expect(own.getAttribute('aria-expanded')).toBe('true');
  });
});

describe('a part of a <DatePicker>', () => {
  it('refuses to render outside a Root', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<DatePicker.Trigger />)).toThrow(
      '<DatePicker.Trigger> must be used inside <DatePicker.Root>',
    );
  });
});
