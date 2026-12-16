// @vitest-environment jsdom

import { windowWidth } from '@kromatv/ui/testing';
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { HeroBackdrop } from './hero-backdrop.component';

afterEach(() => {
  cleanup();
  windowWidth(0);
});

function artHeight() {
  const { container } = render(<HeroBackdrop backdrop="/dune.jpg" gradient="black" />);
  const frame = container.querySelector('img')?.closest('div')?.parentElement?.parentElement;
  return frame ? getComputedStyle(frame).height : null;
}

it('stands the artwork in a band above the text on a phone', () => {
  expect(artHeight()).toBe('460px');
});

it('lays the artwork under the whole hero from a tablet up', () => {
  windowWidth(1024);

  expect(artHeight()).not.toBe('460px');
});
