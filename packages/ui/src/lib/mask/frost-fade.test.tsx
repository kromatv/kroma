// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { type KitConfig, KitProvider } from '#ui/configure';
import { FrostFade } from './frost-fade.component';

afterEach(cleanup);

function bandOf(inset: number, config: KitConfig = {}) {
  const { container } = render(
    <KitProvider config={config}>
      <FrostFade inset={inset} />
    </KitProvider>,
  );
  const layers = Array.from(container.querySelectorAll('div'), (div) => getComputedStyle(div));
  return {
    height: layers.find(({ height }) => height.endsWith('px'))?.height,
    blurs: layers.filter(({ maskImage }) => maskImage.includes('gradient')).length,
    ground: layers.find(({ backgroundImage }) => backgroundImage.includes('gradient'))
      ?.backgroundImage,
  };
}

describe('<FrostFade>', () => {
  it('blurs the page and covers it with the ground, both gone a little below the bar', () => {
    const band = bandOf(100);

    expect(band.height).toBe('132px');
    expect(band.blurs).toBe(1);
    expect(band.ground).toContain('50px');
    expect(band.ground).toContain('132px');
  });

  it('lets the ground alone cover the whole bar where nothing blurs', () => {
    const band = bandOf(100, { frostEnabled: false });

    expect(band.blurs).toBe(0);
    expect(band.ground).toContain('88px');
  });

  it('is only the tail of the ground under a bar that covers its own room', () => {
    const band = bandOf(0);

    expect(band.height).toBe('32px');
    expect(band.blurs).toBe(0);
  });
});
