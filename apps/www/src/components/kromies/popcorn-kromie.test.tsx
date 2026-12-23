// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PopcornKromie } from './popcorn-kromie.component';

afterEach(cleanup);

describe('PopcornKromie', () => {
  it('moves, and stands still for the reader who asked for less motion', () => {
    const { container } = render(<PopcornKromie className="w-full" />);

    const [still, moving] = container.querySelectorAll('source');

    expect(still?.media).toBe('(prefers-reduced-motion: reduce)');
    expect(still?.srcset).toContain('perch.webp');
    expect(moving?.type).toBe('image/avif');
    expect(moving?.srcset).toContain('perch.avif');
  });

  it('keeps its place on the page while its picture loads', () => {
    const { container } = render(<PopcornKromie className="w-full" />);

    const image = container.querySelector('img');

    expect(image?.width).toBe(480);
    expect(image?.height).toBe(523);
    expect(image?.className).toBe('w-full');
  });

  it('says nothing to a reader who hears the page', () => {
    const { container } = render(<PopcornKromie className="w-full" />);

    expect(container.querySelector('img')?.alt).toBe('');
  });
});
