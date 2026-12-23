// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { watchByHand } from '#site/lib/watcher.fixture';
import { PlusDoor } from './plus-door.component';

const isShown = (text: RegExp) => !screen.getByText(text).classList.contains('invisible');

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('PlusDoor', () => {
  it('shows a server nobody reaches, then the same one with the relay', () => {
    watchByHand();
    render(<PlusDoor id="door" />);
    expect(screen.getByRole('radio', { name: 'Without KROMA+' })).toHaveProperty('checked', true);
    expect([isShown(/stops at the router/), isShown(/calls out to our relay/)]).toEqual([
      true,
      false,
    ]);

    fireEvent.click(screen.getByRole('radio', { name: 'With KROMA+' }));

    expect(screen.getByRole('radio', { name: 'With KROMA+' })).toHaveProperty('checked', true);
    expect([isShown(/stops at the router/), isShown(/calls out to our relay/)]).toEqual([
      false,
      true,
    ]);
  });
});
