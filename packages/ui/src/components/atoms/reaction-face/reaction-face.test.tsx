// @vitest-environment jsdom

import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { onScreen } from '#ui/testing';
import { createStyleTestHost } from '#ui/testing-style';
import { ReactionFace } from './reaction-face.component';
import { Every } from './reaction-face.fixtures';

const { render } = createStyleTestHost();

afterEach(() => {
  cleanup();
});

describe('ReactionFace', () => {
  it('draws at the size asked, on its 128 board', () => {
    const { container } = render(onScreen(<ReactionFace kind="heart" size={48} />));

    const svg = container.querySelector('svg');
    expect([svg?.getAttribute('width'), svg?.getAttribute('viewBox')]).toEqual([
      '48',
      '0 0 128 128',
    ]);
  });

  it('fills each face with its own gradients, so two faces on a page never share one', () => {
    const { container } = render(onScreen(<Every />));

    const ids = [...container.querySelectorAll('linearGradient, radialGradient')].map((g) => g.id);
    const used = [...container.querySelectorAll('[fill^="url(#"]')].map((shape) =>
      shape.getAttribute('fill')?.slice(5, -1),
    );
    expect(new Set(ids).size).toBe(ids.length);
    expect(used.every((id) => ids.includes(id ?? ''))).toBe(true);
    expect(ids).toHaveLength(6);
  });

  it('stretches the gradient of a tear around its own middle', () => {
    const { container } = render(onScreen(<ReactionFace kind="sad" />));

    const tear = container.querySelector('radialGradient[id$="-tear"]');
    const [, , , tall = 0, , shift = 0] = [
      ...(tear?.getAttribute('gradientTransform') ?? '').matchAll(/-?[\d.]+/g),
    ].map(Number);
    const middle = Number(tear?.getAttribute('cy'));
    expect(tall).toBeGreaterThan(1);
    expect(middle * tall + shift).toBeCloseTo(middle);
  });

  it('says nothing to assistive tech', () => {
    const { container } = render(onScreen(<ReactionFace kind="star" />));

    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });
});
