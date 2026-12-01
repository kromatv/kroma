// @vitest-environment jsdom

import { act, cleanup, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onScreen, wearsRing } from '#ui/testing';
import { Calendar } from './calendar.component';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 5, 15, 12));
});

afterEach(cleanup);

const onTv = (ui: ReactElement) => render(onScreen(ui, { remote: true }));

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

function ringed(): string[] {
  return [...document.querySelectorAll<HTMLElement>('[aria-label]')]
    .filter((el) => wearsRing(el))
    .map((el) => el.getAttribute('aria-label') ?? '');
}

describe('a calendar under a remote', () => {
  it('opens on the day picked and walks a day at a time', () => {
    onTv(<Calendar.Root defaultValue="2026-11-12" autoFocus />);

    press('ArrowRight');

    expect(ringed()).toEqual(['Friday, November 13, 2026']);
  });

  it('turns the page when the remote steps past the last day', () => {
    onTv(<Calendar.Root defaultValue="2026-11-30" autoFocus />);

    press('Right');

    expect(ringed()).toEqual(['Tuesday, December 1, 2026']);
  });

  it('leaves the grid for the caption from the first row', () => {
    onTv(<Calendar.Root defaultValue="2026-11-03" weekStart={0} autoFocus />);

    press('ArrowUp');

    expect(ringed()).toEqual(['Previous month']);
  });

  it('picks the day under the ring with OK', () => {
    const onValueChange = vi.fn();
    onTv(
      <Calendar.Root
        defaultMonth="2026-11"
        defaultValue="2026-11-12"
        autoFocus
        onValueChange={onValueChange}
      />,
    );

    press('ArrowLeft');
    press('Enter');

    expect(onValueChange).toHaveBeenCalledWith('2026-11-11', expect.anything());
  });
});
