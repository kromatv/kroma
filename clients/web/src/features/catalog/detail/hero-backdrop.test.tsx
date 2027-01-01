import { windowWidth } from '@kromatv/ui/testing';
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { HeroBackdrop } from './hero-backdrop.component';

function artFrame() {
  const { container } = render(<HeroBackdrop backdrop="/dune.jpg" gradient="black" />);
  return container.querySelector('img')?.closest('div')?.parentElement?.parentElement;
}

function artHeight() {
  const frame = artFrame();
  return frame ? getComputedStyle(frame).height : null;
}

it('stands the artwork in a band above the text on a phone', () => {
  expect(artHeight()).toBe('460px');
});

it('darkens past the end of the artwork on a phone, so a screen that rounds it shows no line', () => {
  const fade = artFrame()?.lastElementChild;

  expect(fade && getComputedStyle(fade).bottom).toBe('-1px');
});

it('lays the artwork under the whole hero from a tablet up', () => {
  windowWidth(1024);

  expect(artHeight()).not.toBe('460px');
});
