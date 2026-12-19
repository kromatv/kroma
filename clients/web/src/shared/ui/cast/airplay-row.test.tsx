// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AirPlayRow } from './airplay-row.component';

const inputHost = createInputTestHost();

function mount({ active }: { active: boolean }) {
  const order: string[] = [];
  const show = vi.fn(() => order.push('show'));
  const onPicked = vi.fn(() => order.push('picked'));
  inputHost.render(
    <I18nProvider locale="en">
      <AirPlayRow airPlay={{ active, show }} onPicked={onPicked} />
    </I18nProvider>,
  );
  return { order, show };
}

beforeEach(() => {
  inputHost.clearPressGuard();
});
afterEach(cleanup);

describe('AirPlay in the screen picker', () => {
  it('says what it reaches while nothing plays on it', () => {
    mount({ active: false });

    expect(screen.getByText('AirPlay')).toBeTruthy();
    expect(screen.getByText('Apple TV or a TV with AirPlay')).toBeTruthy();
    expect(screen.getByRole('option', { name: /AirPlay/ }).getAttribute('aria-selected')).toBe(
      'false',
    );
  });

  it('is the selected row while an AirPlay screen has the picture', () => {
    mount({ active: true });

    expect(screen.getByText('Playing on AirPlay')).toBeTruthy();
    expect(screen.getByRole('option', { name: /AirPlay/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });

  it('opens the system picker inside the press, then closes the picker it sits in', () => {
    const { order, show } = mount({ active: false });

    fireEvent.click(screen.getByRole('option', { name: /AirPlay/ }));

    expect(show).toHaveBeenCalledOnce();
    expect(order).toEqual(['show', 'picked']);
  });
});
