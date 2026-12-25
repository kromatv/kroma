// @vitest-environment jsdom

import { shade } from '@kromatv/ui/kit';
import { declared } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { ArtFade } from './art-fade.component';

afterEach(cleanup);

function fade(props: Partial<ComponentProps<typeof ArtFade>> = {}) {
  render(
    <ArtFade lead={120} {...props}>
      <span>Dune</span>
    </ArtFade>,
  );
  const body = screen.getByText('Dune').parentElement;
  return { lead: body?.previousElementSibling, ground: body?.firstElementChild };
}

const paintOf = (node: Element | null | undefined) =>
  node ? declared(node, 'background-image')?.replaceAll(' ', '') : null;

const written = (...colors: string[]) => `linear-gradient(${colors.join(',')})`.replaceAll(' ', '');

describe('the fade under what stands on artwork', () => {
  it('darkens over the artwork, as tall as asked', () => {
    const { lead } = fade({ tone: 'art' });

    expect(lead ? declared(lead, 'height') : null).toBe('120px');
    expect(paintOf(lead)).toBe(written(shade(0), shade(0.38), shade(0.74)));
  });

  it('carries on behind the words, nearly whole at their foot', () => {
    const { ground } = fade({ tone: 'art' });

    expect(paintOf(ground)).toBe(written(shade(0.74), shade(0.9)));
  });

  it('lets a finger through to the artwork', () => {
    const { lead, ground } = fade();

    expect([lead, ground].map((node) => (node ? declared(node, 'pointer-events') : null))).toEqual([
      'none',
      'none',
    ]);
  });
});
