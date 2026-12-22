// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { BOOT_SCREEN_CSS, BootScreen } from './boot-screen.component';

afterEach(() => {
  cleanup();
});

function displayOf(name: string, container: HTMLElement) {
  const node = container.querySelector(`.${name}`);
  return node ? getComputedStyle(node).display : null;
}

it('shows the lockup until a route draws something', () => {
  const { container, rerender } = render(<BootScreen>{null}</BootScreen>);
  const rules = document.createElement('style');
  rules.textContent = BOOT_SCREEN_CSS;
  container.append(rules);
  expect(displayOf('kroma-boot', container)).toBe('flex');

  rerender(<BootScreen>the first page</BootScreen>);

  expect(displayOf('kroma-boot', container)).toBe('none');
});

it('draws the lockup as a decorative picture at its own proportions', () => {
  const { container } = render(<BootScreen>{null}</BootScreen>);

  const lockup = container.querySelector('img');

  expect(lockup?.alt).toBe('');
  expect(lockup?.src).toMatch(/^data:image\/svg\+xml,/);
  expect(lockup?.height).toBe(38);
  expect(lockup?.width).toBeGreaterThan(38);
});
